import { getAdminClient } from '../supabase-admin.js'

/**
 * 文章配图：Cloudflare Workers AI 生图 → Supabase Storage 托管 → 回填正文。
 *
 * 规则：
 * - 不热链外部图片：模型若仍写出 Unsplash/Pexels 等真实 URL，一律换成生成图；MiniMax 返回的 CDN 链接同样先下载再托管。
 * - 生图顺序：Cloudflare（每日免费 Neurons）→ MiniMax（Token Plan）→ picsum。
 * - 不阻塞发布：生图或上传失败（含未配置凭证、每日免费 Neurons 用尽）时回落到 picsum 随机图。
 *   picsum 与内容无关且是外链，只作兜底，避免文章出现无图空档。
 */

const DEFAULT_MODEL = '@cf/black-forest-labs/flux-1-schnell'
const DEFAULT_BUCKET = 'article-images'
// 最多处理前 6 张（与改造前一致）；提示词只要求 3 张，多出的标记直接删掉
const MAX_IMAGES = 6
const GEN_TIMEOUT_MS = 25_000
const STYLE_SUFFIX = 'wide landscape composition, subject centered, editorial flat vector illustration, clean minimal shapes, soft cohesive color palette, no text, no letters, no numbers, no logos, no watermark, no real people'

/** picsum 兜底图：与内容无关的随机图，仅在生图不可用时使用 */
export function getFallbackImageUrl(keyword, index) {
  const seed = encodeURIComponent(String(keyword || 'ai').slice(0, 15) + index)
  return `https://picsum.photos/seed/${seed}/800/400`
}

/** 生图链路是否可用：缺任一凭证都不发请求，直接走兜底 */
export function isImageGenerationEnabled(env = process.env) {
  return Boolean(env.CF_ACCOUNT_ID && env.CF_API_TOKEN && env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
}

/** MiniMax 生图是否可用：Token Plan + Supabase 上传凭证（图要托管到自有 Storage，不热链 CDN） */
export function isMiniMaxImageEnabled(env = process.env) {
  return Boolean(env.MINIMAX_API_KEY && env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
}

/**
 * 解析正文里的 markdown 图片：gen:N 占位符与外部 URL 都算一个「图位」。
 * @returns {{fullMatch: string, alt: string, url: string, isPlaceholder: boolean}[]}
 */
export function parseArticleImages(content) {
  const re = /!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/g
  const slots = []
  let match
  while ((match = re.exec(String(content || ''))) !== null) {
    slots.push({ fullMatch: match[0], alt: match[1].trim(), url: match[2], isPlaceholder: /^gen:\d+$/i.test(match[2]) })
  }
  return slots
}

/** 画面描述太短或只是 cover/image 之类的词时，不足以当提示词 */
export function isUsableAlt(alt) {
  return String(alt || '').trim().split(/\s+/).length >= 4
}

/** 生图提示词：画面描述 + 统一插画风格（不要文字/商标/真人，降低乱画与误导风险） */
export function buildImagePrompt(alt) {
  const subject = String(alt || '').replace(/[#*`[\]()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)
  return `${subject || 'an abstract AI concept'}, ${STYLE_SUFFIX}`
}

/** Storage 对象名：<articleId>-<序号>.jpg */
export function buildImagePath(articleId, index) {
  const id = String(articleId || '').replace(/[^a-zA-Z0-9_-]/g, '') || 'article'
  return `${id}-${index}.jpg`
}

/**
 * 调 Cloudflare Workers AI REST 接口生图，返回图片字节。
 * 只发 prompt；steps/width/height 仅在显式配置时附带（并非每个模型都接受这些参数）。
 */
export async function generateImage(prompt, { env = process.env, fetchImpl = fetch, timeoutMs = GEN_TIMEOUT_MS } = {}) {
  const accountId = env.CF_ACCOUNT_ID
  const token = env.CF_API_TOKEN
  if (!accountId || !token) throw new Error('未配置 CF_ACCOUNT_ID / CF_API_TOKEN')
  const model = env.CF_IMAGE_MODEL || DEFAULT_MODEL
  const body = { prompt }
  const steps = parseInt(env.CF_IMAGE_STEPS || '', 10)
  if (Number.isInteger(steps) && steps > 0) body.steps = steps
  const width = parseInt(env.CF_IMAGE_WIDTH || '', 10)
  const height = parseInt(env.CF_IMAGE_HEIGHT || '', 10)
  if (width > 0 && height > 0) {
    body.width = width
    body.height = height
  }
  const res = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`Cloudflare AI 返回 ${res.status}`)
  const base64 = (await res.json())?.result?.image
  if (!base64) throw new Error('Cloudflare AI 未返回图片')
  return Buffer.from(base64, 'base64')
}

/** 上传到 Supabase Storage 公开 bucket，返回公开链接（图片走自有存储，不热链） */
export async function uploadArticleImage(buffer, path, { env = process.env, adminClient = getAdminClient() } = {}) {
  if (!adminClient) throw new Error('未配置 SUPABASE_SERVICE_ROLE_KEY，无法上传配图')
  const bucket = env.ARTICLE_IMAGE_BUCKET || DEFAULT_BUCKET
  const { error } = await adminClient.storage.from(bucket).upload(path, buffer, {
    contentType: 'image/jpeg',
    upsert: true,
    cacheControl: '31536000',
  })
  if (error) throw new Error(`上传配图失败: ${error.message}`)
  const { data } = adminClient.storage.from(bucket).getPublicUrl(path)
  if (!data?.publicUrl) throw new Error('无法获取配图公开链接')
  return data.publicUrl
}

/**
 * MiniMax image-01 生图（Cloudflare 之外的补充源，Token Plan 额度）。
 * 注意它的失败是 HTTP 200 + base_resp.status_code != 0（如限额 2056），不能只看 res.ok。
 * 返回的是 MiniMax CDN 链接：下载成字节，再由 upload 托管到自有 Storage，不热链。
 */
export async function generateImageMiniMax(prompt, { env = process.env, fetchImpl = fetch, timeoutMs = 60_000 } = {}) {
  const token = env.MINIMAX_API_KEY?.trim()
  if (!token) throw new Error('未配置 MINIMAX_API_KEY')
  const res = await fetchImpl('https://api.minimax.io/v1/image_generation', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.MINIMAX_IMAGE_MODEL || 'image-01', prompt, aspect_ratio: '16:9', n: 1 }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`MiniMax 生图返回 ${res.status}`)
  const json = await res.json()
  const url = json?.data?.image_urls?.[0]
  if (!url) throw new Error(`MiniMax 生图失败: ${json?.base_resp?.status_msg || '未返回图片'}`)
  const image = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) })
  if (!image.ok) throw new Error(`MiniMax 图片下载失败 ${image.status}`)
  return Buffer.from(await image.arrayBuffer())
}

/** 记录图位结果到 stats（可选）：cron 摘要靠它看出「为什么全是 picsum」 */
function recordImageResult(stats, source, error) {
  if (!stats) return
  if (!Array.isArray(stats.errors)) stats.errors = []
  if (source === 'picsum') stats.fallback = (stats.fallback || 0) + 1
  else if (!error) stats.generated = (stats.generated || 0) + 1 // 失败尝试只记原因，不算生成成功
  if (error && stats.errors.length < 5) {
    const reason = `${source}: ${String(error?.message || error).slice(0, 120)}`
    if (!stats.errors.includes(reason)) stats.errors.push(reason)
  }
}

async function resolveImage({ alt, index, keyword, articleId, env, generate, generateMiniMax, upload, stats }) {
  const prompt = buildImagePrompt(alt)
  const path = buildImagePath(articleId, index)
  let attempted = false
  // 顺序：Cloudflare（每日免费 Neurons）→ MiniMax（Token Plan）→ picsum
  if (isImageGenerationEnabled(env)) {
    attempted = true
    try {
      const url = await upload(await generate(prompt, { env }), path, { env })
      recordImageResult(stats, 'cloudflare')
      return url
    } catch (e) {
      console.warn(`[Images] 第 ${index} 张 Cloudflare 生图失败:`, e?.message)
      recordImageResult(stats, 'cloudflare', e)
    }
  }
  if (isMiniMaxImageEnabled(env)) {
    attempted = true
    try {
      const url = await upload(await generateMiniMax(prompt, { env }), path, { env })
      recordImageResult(stats, 'minimax')
      return url
    } catch (e) {
      console.warn(`[Images] 第 ${index} 张 MiniMax 生图失败，回落 picsum:`, e?.message)
      recordImageResult(stats, 'minimax', e)
    }
  }
  // 一个生图源都没配置：把「未配置」也记进摘要，否则巡检只看到 picsum 却不知道原因
  recordImageResult(stats, 'picsum', attempted ? null : new Error('未配置生图凭证（CF 或 MINIMAX_API_KEY + Storage 凭证）'))
  return getFallbackImageUrl(keyword, index)
}

function insertAfterH1(content, imageLine) {
  const lines = content.split('\n')
  const h1 = lines.findIndex(line => /^#\s+\S/.test(line))
  if (h1 === -1) return `${imageLine}\n\n${content}`.trim()
  lines.splice(h1 + 1, 0, '', imageLine)
  return lines.join('\n')
}

function cleanup(content) {
  return content.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * 把正文里的图位换成最终图片链接。
 * - 占位符 gen:N 与模型写出的外部 URL 都算图位，最多处理 maxImages 个，超出的直接删掉；
 * - 一个图位都没有时按标题补一张 hero；
 * - 每个图位：优先生成并托管，失败回落 picsum。
 * - stats（可选）：{ generated, fallback, errors }，把「为什么回落 picsum」带出去，cron 摘要不用翻日志。
 */
export async function applyArticleImages(content, {
  keyword = '',
  title = '',
  articleId = '',
  env = process.env,
  generate = generateImage,
  generateMiniMax = generateImageMiniMax,
  upload = uploadArticleImage,
  maxImages = MAX_IMAGES,
  stats = null,
} = {}) {
  let out = String(content || '')
  const all = parseArticleImages(out)
  for (const slot of all.slice(maxImages)) out = out.replaceAll(slot.fullMatch, '')
  const slots = all.slice(0, maxImages)
  const fallbackAlt = `Illustration for ${title || keyword || 'this guide'}`
  const altOf = slot => (isUsableAlt(slot.alt) ? slot.alt : fallbackAlt)

  let result
  if (slots.length === 0) {
    const url = await resolveImage({ alt: fallbackAlt, index: 1, keyword, articleId, env, generate, generateMiniMax, upload, stats })
    result = insertAfterH1(cleanup(out), `![${fallbackAlt}](${url})`)
  } else {
    const urls = await Promise.all(slots.map((slot, i) => resolveImage({
      alt: altOf(slot),
      index: i + 1,
      keyword,
      articleId,
      env,
      generate,
      generateMiniMax,
      upload,
      stats,
    })))
    slots.forEach((slot, i) => {
      out = out.replaceAll(slot.fullMatch, `![${altOf(slot)}](${urls[i]})`)
    })
    result = cleanup(out)
  }
  // 兜底：清掉格式写坏、没被解析到的 gen: 残留标记（含被截断、括号没闭合的），避免渲染成正文乱码
  return result.replace(/!\[[^\]\n]*\]\(\s*gen:[^)\n]*(?:\)|(?=\s|$))/gi, '').replace(/\n{3,}/g, '\n\n')
}

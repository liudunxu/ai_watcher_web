import { generateSEOArticle, extractMetadata, rejectArticleReason } from './generator.js'
import { applyArticleImages } from './images.js'
import { applyReview, parseTitleCandidates, reviewArticle } from './review.js'
import { ensureLeadingH1, resolveArticleTitle } from '../articleTitle.js'
import { containsCjk, isAiRelatedText } from './intent.js'
import { hasStaleCommercialYear } from '../articleQuality.js'
import { pingIndexNow } from '../indexnow.js'
import { supabase } from '../supabase.js'
import { revalidatePath, revalidateTag } from 'next/cache.js'

const TABLE_KEYWORDS = 'seo_keywords'
const TABLE_ARTICLES = 'seo_articles'

// 评审认为「无来源具体数据」概率达到该阈值即拦截发布（仍留关键词，热点垃圾选题由 cron 标记 skipped）。
export const MAX_INVENTED_RISK = 0.8
export const MIN_TOPIC_FIT = 0.6

function makeError(message, code) {
  const error = new Error(message)
  if (code) error.code = code
  return error
}

export function generateShortId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export function resolveArticleIdentity(existing, fallbackId) {
  const articleId = existing?.article_id || fallbackId
  return { articleId, pagePath: existing?.page_path || `/article/${articleId}` }
}

export function isHighInventedRisk(review) {
  return Boolean(!review?.skipped && typeof review?.inventedRisk === 'number' && review.inventedRisk >= MAX_INVENTED_RISK)
}

export function isLowTopicFit(review) {
  return Boolean(!review?.skipped && typeof review?.topicFit === 'number' && review.topicFit < MIN_TOPIC_FIT)
}

async function findExistingArticle(effectiveKeyword) {
  try {
    const { data, error } = await supabase
      .from(TABLE_ARTICLES)
      .select('article_id, page_path')
      .eq('keyword', effectiveKeyword)
      .maybeSingle()
    if (error || !data?.article_id) return null
    return data
  } catch {
    return null
  }
}

/**
 * 生成并保存一篇 SEO 文章（generate 路由与每日 Cron 共用）。
 * 顺序：生成正文 → 标题候选解析 → 评审（含无来源数字风险拦截）→ 发布级硬校验 → 配图 → 按原 URL 落库。
 * 重写同一 keyword 时复用原 article_id/page_path，避免换 URL 让已收录页面变 404。
 */
export async function generateAndSaveArticle({ keyword, userContent, targetQuery, remainingMs } = {}) {
  let effectiveKeyword = keyword
  if (!effectiveKeyword && userContent) {
    effectiveKeyword = userContent.slice(0, 50).replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, ' ').trim() || '主题文章'
  }
  if (!effectiveKeyword) {
    throw makeError('关键词或内容不能为空')
  }
  if (userContent && !isAiRelatedText(`${effectiveKeyword} ${targetQuery || ''} ${userContent}`)) {
    throw makeError('趋势材料与 AI 主题无关，不予发布', 'off-topic')
  }

  const existing = await findExistingArticle(effectiveKeyword)
  const { articleId, pagePath: articlePath } = resolveArticleIdentity(existing, generateShortId())
  const deadline = remainingMs ? Date.now() + remainingMs : Infinity

  const meta = {}
  const content = await generateSEOArticle(effectiveKeyword, userContent, { targetQuery, remainingMs, meta })
  const { titles, content: withoutTitles } = parseTitleCandidates(content)
  const review = remainingMs && Date.now() > deadline - 20_000
    ? { skipped: 'time-budget' }
    : await reviewArticle({ keyword: effectiveKeyword, content: withoutTitles, titles, userContent, research: meta.research || '' })

  if (isHighInventedRisk(review)) {
    throw makeError(`无来源具体数据风险过高（invented_risk=${review.inventedRisk}），不予发布`, 'invented-claims')
  }
  if (isLowTopicFit(review)) {
    throw makeError(`文章与 AI 主题相关性不足（topic_fit=${review.topicFit}），不予发布`, 'off-topic')
  }

  const fixedContent = applyReview(withoutTitles, review)
  const metadata = await extractMetadata(fixedContent, effectiveKeyword, userContent)
  const finalText = ensureLeadingH1(fixedContent, metadata.title, effectiveKeyword)
  if (containsCjk(metadata.title)) throw makeError('标题包含非英文字符', 'quality-rejected')
  if (hasStaleCommercialYear(metadata.title)) throw makeError('标题仍使用已过期的推荐年份', 'quality-rejected')
  const rejectReason = rejectArticleReason(finalText)
  if (rejectReason) throw makeError(`文章内容不可发布（${rejectReason}）`, 'thin-content')
  if (!isAiRelatedText(finalText)) throw makeError('正文与 AI 主题无关，不予发布', 'off-topic')

  const imageStats = { generated: 0, fallback: 0, errors: [] }
  const illustrated = await applyArticleImages(finalText, {
    keyword: effectiveKeyword,
    title: resolveArticleTitle({ title: metadata.title, keyword: effectiveKeyword, content: finalText }),
    articleId,
    stats: imageStats,
  })
  if (/\bgen:\d+\b/.test(illustrated)) {
    throw makeError('正文残留未替换的图片占位符', 'thin-content')
  }

  const now = new Date().toISOString()
  const { error: upsertError } = await supabase
    .from(TABLE_ARTICLES)
    .upsert({
      keyword: effectiveKeyword,
      title: metadata.title,
      description: metadata.description,
      content: illustrated,
      page_path: articlePath,
      generated_at: now,
      article_id: articleId,
    }, { onConflict: 'keyword' })

  if (upsertError) {
    throw makeError(`文章保存失败: ${upsertError.message}`)
  }

  if (keyword) {
    const { error: kwError } = await supabase
      .from(TABLE_KEYWORDS)
      .update({ status: 'done', updated_at: now, generated_at: now, page_path: articlePath, article_id: articleId })
      .eq('keyword', keyword)
    if (kwError) console.error('更新关键词状态失败:', kwError)
  }

  // 发布/重写成功后主动失效文章数据缓存与 ISR 页面缓存：保证用户与 IndexNow 爬虫立刻拿到新正文，同时日常访问命中缓存
  try {
    revalidateTag('seo-articles')
    for (const p of [articlePath, '/', '/articles', '/sitemap.xml', '/feed.xml']) revalidatePath(p)
  } catch (e) {
    console.warn('[Pipeline] 刷新页面缓存失败(忽略):', e?.message)
  }

  await pingIndexNow(`https://www.zkwatcher.top${articlePath}`)

  return {
    success: true,
    keyword: effectiveKeyword,
    articleId,
    metadata,
    review,
    contentLength: illustrated.length,
    pagePath: articlePath,
    images: imageStats,
  }
}

import { supabasePublicRead } from './supabase.js'
import { resolveArticleTitle } from './articleTitle.js'
import { isIndexableArticle } from './articleQuality.js'
import { unstable_cache } from 'next/cache.js'
import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

marked.setOptions({ gfm: true, breaks: true })

// 公开文章读取缓存 1 小时：文章发布/重写成功后 pipeline 会 revalidateTag('seo-articles') 立即失效，
// 避免覆盖 supabase.js 里的全局 no-store（no-store 会让 ISR 形同虚设）。
const ARTICLE_CACHE_TAG = 'seo-articles'

async function queryArticleById(articleId) {
  const { data, error } = await supabasePublicRead
    .from('seo_articles')
    .select('*')
    .eq('article_id', articleId)
    .single()
  if (error && error.code !== 'PGRST116') {
    // DB 暂时故障时抛错让 Next 返回 500（爬虫稍后重试），不能伪装成 404 导致已收录文章被去索引；异常结果不入缓存
    console.error('读取文章失败:', error.message)
    throw new Error(`读取文章失败: ${error.message}`)
  }
  if (!data) return null
  return { ...data, title: resolveArticleTitle(data) }
}

const getCachedArticleById = unstable_cache(queryArticleById, ['article-by-id-v1'], {
  revalidate: 3600,
  tags: [ARTICLE_CACHE_TAG],
})

/** 按 article_id 读取文章（带 1 小时数据缓存 + 发布时主动失效） */
export async function getArticleById(articleId) {
  if (!articleId) return null
  return getCachedArticleById(articleId)
}

// 只把瘦身后的列表（不含正文 content）存进缓存：500 篇也只有几十 KB；全量正文仅在缓存未命中时读一次
async function queryIndexableSlimArticles() {
  try {
    const { data, error } = await supabasePublicRead
      .from('seo_articles')
      .select('article_id, keyword, title, description, generated_at, page_path, content')
      .order('generated_at', { ascending: false })
      .limit(500)
    if (error) {
      console.error('读取文章列表失败:', error.message)
      return []
    }
    return (data || [])
      .filter((a) => (a.page_path || a.article_id) && isIndexableArticle(a))
      .map(({ content, ...rest }) => ({ ...rest, title: resolveArticleTitle({ ...rest, content }) }))
  } catch (e) {
    console.error('读取文章列表异常:', e?.message)
    return []
  }
}

const getCachedSlimArticles = unstable_cache(queryIndexableSlimArticles, ['indexable-slim-articles-v1'], {
  revalidate: 3600,
  tags: [ARTICLE_CACHE_TAG],
})

export async function getLatestArticles(limit = 6) {
  return (await getCachedSlimArticles()).slice(0, limit)
}

/** 收录级文章全集（/articles 归档、sitemap、RSS 共用瘦身缓存列表）：不再每次请求拉全量正文。 */
export async function getIndexableArticles(limit = 500) {
  return (await getCachedSlimArticles()).slice(0, limit)
}

/** 文章页「Related guides」内链：直接在已缓存的瘦身列表上算相关度，零额外数据库请求。 */
const RELATED_STOP_WORDS = new Set(['with', 'from', 'that', 'this', 'into', 'using', 'what', 'how', 'are', 'for', 'the', 'and'])

export async function getRelatedArticles(keyword, excludeArticleId, limit = 4) {
  const pool = await getCachedSlimArticles()
  const terms = new Set(
    String(keyword || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(w => w.length >= 3 && !RELATED_STOP_WORDS.has(w))
  )
  const scored = pool
    .filter(a => a.article_id !== excludeArticleId)
    .map(a => {
      const words = new Set(`${a.keyword || ''} ${a.title || ''}`.toLowerCase().split(/[^a-z0-9]+/))
      let score = 0
      for (const t of terms) if (words.has(t)) score++
      return { article: a, score }
    })
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map(s => s.article)
}

/**
 * XSS 清理：内容为 LLM 生成，而提示词里混着公开新闻标题/摘要，可能被注入原始 HTML。
 * 此前的几条正则只认带引号的 on…= / javascript:，实测 <img src=x onerror=alert(1)> 原样通过。
 * 用 sanitize-html 白名单清理：纯 JS 实现，不引 jsdom——isomorphic-dompurify 在 Vercel
 * 函数里会让引用本文件的页面（首页、文章页）整体 500。script/style 标签与事件属性、
 * javascript: 链接都会被去掉，只放行 https/http。
 */
function sanitize(html) {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
    allowedAttributes: {
      '*': ['class'],
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'loading', 'decoding', 'fetchpriority', 'width', 'height'],
    },
    allowedSchemes: ['https', 'http'],
  })
}

/**
 * 一次遍历装饰所有配图：首图一律 eager + fetchpriority=high（利于 LCP），其余 lazy；
 * 补 16:9 宽高属性防布局偏移；自有 Storage 生成图包 figure + 图注，外链兜底图不套 figure。
 */
function decorateImages(html) {
  const marker = `/storage/v1/object/public/${process.env.ARTICLE_IMAGE_BUCKET || 'article-images'}/`
  let first = true
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /src="([^"]*)"/i.exec(tag)?.[1] || ''
    const alt = /alt="([^"]*)"/i.exec(tag)?.[1] || ''
    const loadingAttrs = first
      ? 'loading="eager" fetchpriority="high" decoding="async" width="800" height="450"'
      : 'loading="lazy" decoding="async" width="800" height="450"'
    first = false
    if (tag.includes(marker)) {
      return `<figure class="gen-figure"><img class="gen-image" src="${src}" alt="${alt}" ${loadingAttrs}><figcaption>AI-generated illustration</figcaption></figure>`
    }
    return `<img class="rounded-xl w-full max-w-2xl mx-auto my-8 shadow-lg" src="${src}" alt="${alt}" ${loadingAttrs}>`
  })
}

/** Markdown -> 带样式的 HTML（与服务端渲染共用） */
export function renderArticleHtml(md) {
  if (!md) return ''
  const cleanMd = String(md).replace(/!\[[^\]\n]*\]\(\s*gen:[^\n]*/gi, '')
  let html = marked.parse(cleanMd)
  html = html.replace(/<p>\s*<\/p>/gi, '')
  html = decorateImages(html)
  html = html.replace(/<p>\s*(<figure[\s\S]*?<\/figure>)\s*<\/p>/gi, '$1')
  return sanitize(html)
}

/** 直接从 Markdown 提首图 URL（og:image 用），不需要先跑一遍完整 HTML 渲染与清洗。 */
export function firstMarkdownImage(md) {
  const match = String(md || '').match(/!\[[^\]]*\]\(\s*([^\s)]+)/)
  const url = match ? match[1] : ''
  return /^https?:\/\//i.test(url) ? url : ''
}

/** 从 HTML 中提取第一张图，用作 og:image */
export function firstImage(html) {
  const m = html ? html.match(/<img[^>]+src=["']([^"']+)["']/i) : null
  return m ? m[1] : ''
}

import { supabase } from './supabase.js'
import { resolveArticleTitle } from './articleTitle.js'
import { isIndexableArticle } from './articleQuality.js'
import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

marked.setOptions({ gfm: true, breaks: true })

/** 按 article_id 读取文章（服务端直连 Supabase，避免回环 fetch 多一次函数调用） */
export async function getArticleById(articleId) {
  if (!articleId) return null
  const { data, error } = await supabase
    .from('seo_articles')
    .select('*')
    .eq('article_id', articleId)
    .single()
  if (error && error.code !== 'PGRST116') {
    // DB 暂时故障时抛错让 Next 返回 500（爬虫稍后重试），不能伪装成 404 导致已收录文章被去索引
    console.error('读取文章失败:', error.message)
    throw new Error(`读取文章失败: ${error.message}`)
  }
  if (!data) return null
  // 存量文章 title 可能是裸关键词（模型漏写 H1 时的退化值）：统一解析后再交给页面
  return { ...data, title: resolveArticleTitle(data) }
}

/**
 * 最新文章列表（首页「Latest guides」区块用）。
 * 文章此前只出现在 sitemap/RSS 里，公开页面没有任何内链；这里给首页提供数据。
 * 失败返回空数组，不阻塞页面。
 */
async function fetchCleanArticles(limit) {
  try {
    const { data, error } = await supabase
      .from('seo_articles')
      .select('article_id, keyword, title, description, generated_at, page_path, content')
      .order('generated_at', { ascending: false })
      .limit(limit)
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

export async function getLatestArticles(limit = 6) {
  return fetchCleanArticles(limit)
}

/** 收录级文章全集（/articles 归档、sitemap、RSS 共用）：剔除薄碎片/坏图残留/伪引用，避免给爬虫喂差页。 */
export async function getIndexableArticles(limit = 500) {
  return fetchCleanArticles(limit)
}

/** 文章页「Related guides」内链：优先共享关键词实体的文章，不足用最新文章补齐。 */
export async function getRelatedArticles(keyword, excludeArticleId, limit = 4) {
  const pool = await fetchCleanArticles(100)
  const terms = new Set(String(keyword || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4))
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
 * 自有 Storage 里的生成配图：包成 figure + 「AI 生成插画」说明，
 * 首张（hero）eager + 高优先级，其余 lazy；外链兜底图（picsum）保持原样。
 */
function decorateGeneratedImages(html) {
  const marker = `/storage/v1/object/public/${process.env.ARTICLE_IMAGE_BUCKET || 'article-images'}/`
  let first = true
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    if (!tag.includes(marker)) return tag
    const src = /src="([^"]*)"/i.exec(tag)?.[1] || ''
    const alt = /alt="([^"]*)"/i.exec(tag)?.[1] || ''
    const loading = first ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'
    first = false
    return `<figure class="gen-figure"><img class="gen-image" src="${src}" alt="${alt}" ${loading} decoding="async"><figcaption>AI-generated illustration</figcaption></figure>`
  })
}

/** Markdown -> 带样式的 HTML（与服务端渲染共用） */
export function renderArticleHtml(md) {
  if (!md) return ''
  const cleanMd = String(md).replace(/!\[[^\]\n]*\]\(\s*gen:[^\n]*/gi, '')
  let html = marked.parse(cleanMd)
  html = html.replace(/<img([^>]*)>/gi, (match, attrs) => {
    if (attrs.includes('class=')) return match
    return `<img class="rounded-xl w-full max-w-2xl mx-auto my-8 shadow-lg" loading="lazy"${attrs}>`
  })
  html = html.replace(/<p>\s*<\/p>/gi, '')
  return sanitize(decorateGeneratedImages(html))
}

/** 从 HTML 中提取第一张图，用作 og:image */
export function firstImage(html) {
  const m = html ? html.match(/<img[^>]+src=["']([^"']+)["']/i) : null
  return m ? m[1] : ''
}

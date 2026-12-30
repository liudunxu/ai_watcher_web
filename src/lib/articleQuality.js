import { containsCjk, isAiRelatedText } from './seo/intent.js'

// 线上收录底线（存量文章复核）：300 词以下的薄碎片、未闭合/残留 gen: 占位符、
// 中文标题/大段中文正文、非 AI 主题、过期商业推荐年份、无链接 [1] 伪引用，一律 noindex 并移出 sitemap/内链。
export const INDEXABLE_MIN_WORDS = 300

export function countBodyWords(markdown) {
  const text = String(markdown || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#*`_~>|[\]()=+-]/g, ' ')
  return text.split(/\s+/).filter(token => /[A-Za-z0-9]/.test(token)).length
}

export function hasStaleCommercialYear(title, now = new Date()) {
  const text = String(title || '')
  if (!/\b(?:best|top|review|pricing|alternatives?|tools)\b/i.test(text)) return false
  const currentYear = now.getUTCFullYear()
  return [...text.matchAll(/\b(20\d{2})\b/g)].some(match => Number(match[1]) < currentYear)
}

export function articleQualityIssues(article, { now = new Date() } = {}) {
  const content = String(article?.content || '')
  const title = String(article?.title || '')
  if (!content.trim()) return ['missing-content']
  const issues = []
  const words = countBodyWords(content)
  if (words < INDEXABLE_MIN_WORDS) issues.push(`too-short(${words})`)
  // 先剥掉完整的图片语法，剩下的 ![ 或 gen: 就是格式写坏的残留
  const withoutCompleteImages = content.replace(/!\[[^\]\n]*\]\([^)\n]+\)/g, '')
  if (/!\[|\]\(\s*gen:/i.test(withoutCompleteImages) || /\bgen:\d+\b/i.test(withoutCompleteImages)) {
    issues.push('broken-image-markup')
  }
  const cjkCount = (content.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length
  if (containsCjk(title) || cjkCount > 40) issues.push('non-english')
  if (/\[\d{1,2}\](?!\()/.test(content)) issues.push('unlinked-citation')
  if (hasStaleCommercialYear(title, now)) issues.push('stale-year')
  const topicalText = content
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]\n]*\]\([^)\n]+\)/g, ' ')
  if (!isAiRelatedText(`${title} ${topicalText}`)) issues.push('off-topic')
  return issues
}

export function isIndexableArticle(article) {
  return articleQualityIssues(article).length === 0
}

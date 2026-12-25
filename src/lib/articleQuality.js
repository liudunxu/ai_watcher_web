import { containsCjk } from './seo/intent.js'

// 线上收录底线（存量文章复核）：300 词以下的薄碎片、未闭合/残留 gen: 占位符、
// 中文标题/大段中文正文、模型编造且没链接的 [1] 数字引用，一律 noindex 并移出 sitemap/内链。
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

export function articleQualityIssues(article) {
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
  return issues
}

export function isIndexableArticle(article) {
  return articleQualityIssues(article).length === 0
}

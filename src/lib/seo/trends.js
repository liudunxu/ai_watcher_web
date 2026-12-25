import { AI_RELEVANCE_RE } from './intent.js'
import { EXTERNAL_SOURCES } from './sources.js'

// Trending-topic discovery for the ENGLISH AI site.
// Search-demand sources first (Google Trends US / Google News RSS / Autocomplete handled in cron),
// then community & developer traction (HN high-signal AI stories, Hugging Face, Product Hunt, GitHub, GDELT).
// Chinese media hot lists (36kr / 财联社 / newsnow) 已退出热点池：整句中文标题多次原样进英文关键词库且偏离英文搜索需求。

export function isRelevantTopic(title) {
  return AI_RELEVANCE_RE.test(String(title || ''))
}

/** 兼容旧自检的时间字段解析器；当前热点池已不再依赖 newsnow 热榜。 */
export function parseNewsnowTime(item) {
  return Number(item?.extra?.date ?? item?.pubDate) || Date.parse(item?.pubDate) || null
}

const normalizeTitle = title => String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * 按来源轮转取题：避免单一来源靠数量把其他来源挤掉；priorityGroups（如 Google Trends）若有货先取首条。
 */
export function interleaveBySource(items, limit = items.length, { priorityGroups = [] } = {}) {
  const groups = new Map()
  for (const item of items) {
    const key = item.group || item.source || 'unknown'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  for (const list of groups.values()) list.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0))
  const orderedKeys = [...groups.keys()].sort((a, b) =>
    (groups.get(b)[0]?.publishedAt || 0) - (groups.get(a)[0]?.publishedAt || 0))

  const out = []
  for (const priority of priorityGroups) {
    const list = groups.get(priority)
    if (list?.length && out.length < limit) out.push(list.shift())
  }
  for (let round = 0; out.length < limit; round++) {
    let added = false
    for (const key of orderedKeys) {
      const list = groups.get(key)
      if (round >= list.length) continue
      out.push(list[round])
      added = true
      if (out.length >= limit) break
    }
    if (!added) break
  }
  return out
}

/**
 * Fetch and filter AI topics. Parallel; a failing source is skipped.
 */
export async function fetchTrendingTopics({ limit = 25, priorityGroups = [] } = {}) {
  const results = await Promise.allSettled(EXTERNAL_SOURCES.map(fetchTopics => fetchTopics()))
  const topics = new Map()
  for (const r of results) {
    if (r.status !== 'fulfilled') continue
    for (const item of r.value) {
      const title = String(item.title || '').trim()
      if (!title || title.length < 6 || title.length > 200) continue
      if (!item.relevant && !isRelevantTopic(title)) continue
      const key = normalizeTitle(item.searchQuery || title)
      if (!key || topics.has(key)) continue
      topics.set(key, { ...item, title })
    }
  }
  return interleaveBySource([...topics.values()], limit, { priorityGroups })
}

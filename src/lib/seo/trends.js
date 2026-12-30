import { isAiRelatedText } from './intent.js'
import { EXTERNAL_SOURCES } from './sources.js'

// Trending-topic discovery for the ENGLISH AI site.
// Search-demand sources first (Google Trends US / Google News RSS / Autocomplete handled in cron),
// then community & developer traction (HN high-signal AI stories, Hugging Face, Product Hunt, GitHub, GDELT).
// Chinese media hot lists (36kr / 财联社 / newsnow) 已退出热点池：整句中文标题多次原样进英文关键词库且偏离英文搜索需求。

export function isRelevantTopic(title) {
  return isAiRelatedText(title)
}

/** 兼容旧自检的时间字段解析器；当前热点池已不再依赖 newsnow 热榜。 */
export function parseNewsnowTime(item) {
  return Number(item?.extra?.date ?? item?.pubDate) || Date.parse(item?.pubDate) || null
}

const normalizeTitle = title => String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function parseSearchVolume(heat) {
  const match = String(heat || '').match(/([\d.]+)\s*([km])?\s*\+?\s*searches?/i)
  if (!match) return 0
  const multiplier = match[2]?.toLowerCase() === 'm' ? 1_000_000 : match[2]?.toLowerCase() === 'k' ? 1000 : 1
  return Math.round(Number(match[1]) * multiplier) || 0
}

export function trendScore(item, now = Date.now()) {
  const volume = parseSearchVolume(item?.heat)
  const volumeScore = volume ? Math.log10(volume + 1) * 20 : 0
  const publishedMs = Number(item?.publishedAt)
  const ageHours = Number.isFinite(publishedMs) && publishedMs > 0 ? Math.max(0, (now - publishedMs) / 3600_000) : 72
  const freshnessScore = Math.max(0, 48 - ageHours) * 1.5
  const sourceScore = item.group === 'Google Trends' ? 40 : item.group === 'Google News' ? 20 : 10
  const intentScore = /pricing|price|vs\.?|versus|review|alternatives?|how to|download/i.test(`${item.searchQuery || ''} ${item.title || ''}`) ? 15 : 0
  const directSourceScore = /^https?:\/\//i.test(item.url || '') ? 5 : 0
  return Math.round((volumeScore + freshnessScore + sourceScore + intentScore + directSourceScore) * 10) / 10
}

/**
 * 按来源轮转取题：避免单一来源靠数量把其他来源挤掉；priorityGroups（如 Google Trends）若有货先取首条。
 */
export function interleaveBySource(items, limit = items.length, { priorityGroups = [], scored = false } = {}) {
  const groups = new Map()
  for (const item of items) {
    const key = item.group || item.source || 'unknown'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  const scoreOf = item => scored ? Number(item.trendScore) || 0 : Number(item.publishedAt) || 0
  for (const list of groups.values()) list.sort((a, b) => scoreOf(b) - scoreOf(a))
  const orderedKeys = [...groups.keys()].sort((a, b) => scoreOf(groups.get(b)[0]) - scoreOf(groups.get(a)[0]))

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
export async function fetchTrendingTopics({ limit = 25, priorityGroups = [], now = Date.now() } = {}) {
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
      topics.set(key, { ...item, title, trendScore: trendScore(item, now) })
    }
  }
  return interleaveBySource([...topics.values()], limit, { priorityGroups, scored: true })
}

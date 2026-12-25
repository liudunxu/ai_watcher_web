import { redis } from '../redis.js'

const CONTEXT_TTL_SECONDS = 14 * 86400

function keyFor(keyword) {
  return `seo:kwctx:${encodeURIComponent(String(keyword || '').trim()).slice(0, 180)}`
}

/** 把热点原始上下文存 Redis（14 天 TTL）：pending 次日重试时仍能还原新闻来源与 targetQuery，不依赖改表。 */
export async function saveKeywordContexts(items = [], { redisClient = redis } = {}) {
  if (!Array.isArray(items) || items.length === 0) return 0
  const jobs = items.filter(item => item?.keyword).map(item => {
    const payload = {
      keyword: item.keyword,
      targetQuery: item.targetQuery || item.keyword,
      headline: item.headline || '',
      source: item.source || '',
      url: item.url || '',
      summary: item.summary || '',
      publishedAt: item.publishedAt || null,
      heat: item.heat || '',
    }
    return redisClient.set(keyFor(item.keyword), JSON.stringify(payload), { ex: CONTEXT_TTL_SECONDS })
  })
  const settled = await Promise.allSettled(jobs)
  return settled.filter(r => r.status === 'fulfilled').length
}

export async function loadKeywordContexts(keywords = [], { redisClient = redis } = {}) {
  const map = new Map()
  const unique = [...new Set(keywords.filter(Boolean))]
  if (!unique.length) return map
  const settled = await Promise.allSettled(unique.map(keyword => redisClient.get(keyFor(keyword))))
  settled.forEach((res, i) => {
    if (res.status !== 'fulfilled' || !res.value) return
    try {
      const value = typeof res.value === 'string' ? JSON.parse(res.value) : res.value
      if (value && typeof value === 'object') map.set(unique[i], value)
    } catch { /* 忽略脏数据 */ }
  })
  return map
}

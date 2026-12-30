import { commercialKind } from './generator.js'

export function parseRefreshedKeywords(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(parsed) ? parsed.map(item => String(item || '')).filter(Boolean) : []
  } catch {
    return []
  }
}

export function pickRefreshCandidate(rows = [], { refreshedKeywords = [], today } = {}) {
  const refreshed = new Set(refreshedKeywords.map(value => value.toLowerCase()))
  const dayStart = today ? Date.parse(`${today}T00:00:00.000Z`) : Date.now()
  return rows
    .filter(row => row?.keyword && commercialKind(row.keyword))
    .filter(row => !refreshed.has(row.keyword.toLowerCase()))
    .filter(row => !row.generated_at || Date.parse(row.generated_at) < dayStart)
    .sort((a, b) => (Date.parse(a.generated_at) || 0) - (Date.parse(b.generated_at) || 0))[0] || null
}

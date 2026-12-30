import { searchTavilyResults } from './research.js'

const DOMAIN_ALIASES = {
  chatgpt: ['chatgpt.com', 'openai.com'],
  claude: ['claude.ai', 'claude.com', 'anthropic.com'],
  'claude-code': ['claude.ai', 'claude.com', 'anthropic.com', 'docs.anthropic.com'],
  gemini: ['google.com', 'deepmind.google'],
  'microsoft-copilot': ['microsoft.com'],
  'github-copilot': ['github.com', 'github.blog'],
  cursor: ['cursor.com', 'cursor.sh'],
  windsurf: ['windsurf.com', 'codeium.com'],
  midjourney: ['midjourney.com'],
  runway: ['runwayml.com'],
  elevenlabs: ['elevenlabs.io'],
  'dall-e-3': ['openai.com'],
  sora: ['sora.com', 'openai.com'],
  'google-veo': ['google.com', 'deepmind.google'],
  'notion-ai': ['notion.com', 'notion.so'],
}

const SEARCH_QUERIES = {
  gemini: 'Gemini app Google AI Pro subscription pricing free plan',
  'microsoft-copilot': 'Microsoft Copilot consumer Pro pricing free plan',
  'github-copilot': 'GitHub Copilot individual plans pricing free tier',
  perplexity: 'Perplexity Pro pricing USD free plan',
}

const SEARCH_DOMAINS = {
  gemini: ['one.google.com', 'gemini.google.com', 'support.google.com'],
}

const SOURCE_EXCLUDES = {
  gemini: /aistudio\.google\.com|ai[ -]?studio|api pricing|sites\.google\.com/i,
}

const LOCALE_RE = /\/(?:ja|ru-RU|zh-Hans|de-DE|bn-BD)(?:\/|$)|[?&]region=tr\b|[?&](?:hl|lr|lang|locale)=[a-z-]*(?:zh|ja|ru|de|fr|ko|es|pt)/i

function sourceResultScore(result, tool) {
  const text = `${result.title || ''} ${result.url || ''}`
  let score = /pricing|plans|subscription/i.test(text) ? 20 : 0
  if (String(result.title || '').toLowerCase().includes(tool.name.toLowerCase())) score += 10
  if (LOCALE_RE.test(result.url || '')) score -= 50
  if (SOURCE_EXCLUDES[tool.slug]?.test(text)) score -= 100
  return score
}

const normalizeText = value => String(value || '').replace(/\s+/g, ' ').trim()

function hostname(value) {
  try { return new URL(value).hostname.toLowerCase() } catch { return '' }
}

export function officialDomains(tool) {
  const aliases = DOMAIN_ALIASES[tool.slug] || []
  const host = hostname(tool.website)
  return [...new Set([host, ...aliases].filter(Boolean))]
}

export function isOfficialUrl(value, tool) {
  const host = hostname(value)
  return officialDomains(tool).some(domain => host === domain || host.endsWith(`.${domain}`))
}

function decodeHtml(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
}

export function htmlToText(html) {
  return normalizeText(decodeHtml(String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')))
}

async function fetchSource(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'AIWatcherResearch/1.0 (+https://www.zkwatcher.top)' },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || ''
    if (!/text\/html|text\/plain|application\/xhtml\+xml/i.test(contentType)) return null
    const html = await res.text()
    const text = htmlToText(html).slice(0, 18000)
    if (text.length < 200) return null
    return { url: res.url || url, text }
  } catch {
    return null
  }
}

export async function collectOfficialSources(tool, {
  search = searchTavilyResults, fetchImpl = fetch, limit = 3,
} = {}) {
  const domainQuery = (SEARCH_DOMAINS[tool.slug] || officialDomains(tool)).map(domain => `site:${domain}`).join(' OR ')
  const query = SEARCH_QUERIES[tool.slug] || `${tool.name} pricing free tier`
  const [targetedResults, broadResults] = await Promise.all([
    search(`${domainQuery} ${query}`, { maxResults: 8 }),
    search(`${query} official`, { maxResults: 8 }),
  ])
  const results = [...targetedResults, ...broadResults]
  const officialResults = results
    .filter(result => isOfficialUrl(result.url, tool))
    .filter(result => !LOCALE_RE.test(result.url || ''))
    .filter(result => !SOURCE_EXCLUDES[tool.slug]?.test(`${result.title || ''} ${result.url || ''}`))
    .filter((result, index, array) => array.findIndex(other => other.url === result.url) === index)
    .sort((a, b) => sourceResultScore(b, tool) - sourceResultScore(a, tool))
  let origin = ''
  try { origin = new URL(tool.website).origin } catch { origin = '' }
  const candidates = [...new Set([
    origin && `${origin}/pricing`,
    ...officialResults.map(result => result.url),
    tool.website,
  ].filter(Boolean))].slice(0, limit)
  const sources = []
  for (const url of candidates) {
    const source = await fetchSource(url, fetchImpl)
    if (source && isOfficialUrl(source.url, tool)) {
      sources.push(source)
      continue
    }
    const fallback = officialResults.find(result => result.url === url && result.content.length >= 100)
    if (fallback) sources.push({ url: fallback.url, text: fallback.content.slice(0, 6000) })
  }
  return sources.filter((source, index) => sources.findIndex(other => other.url === source.url) === index)
}

export function buildToolEvidencePrompt(tool, sources) {
  return `You verify pricing and feature claims for an AI tools directory. Use only the supplied official website text.

Tool: ${tool.name} (${tool.slug})
Current pricing model: ${tool.pricingModel}
Current free-tier value: ${tool.hasFreeTier}
Current pricing summary: ${tool.pricingSummary}
Current features: ${JSON.stringify(tool.features)}

Official sources:
${sources.map((source, index) => `SOURCE ${index + 1}\nURL: ${source.url}\nTEXT:\n${source.text}`).join('\n\n').slice(0, 30000)}

Return STRICT JSON only:
{
  "claims": [
    {
      "field": "pricingSummary | pricingModel | hasFreeTier | feature",
      "value": "verified value; hasFreeTier must be true or false",
      "source_url": "exact source URL",
      "evidence": "exact contiguous excerpt copied from that source"
    }
  ]
}

Rules:
- Every evidence excerpt must be copied verbatim from the supplied source text, without ellipses or paraphrasing.
- Use pricingSummary once, pricingModel at most once, hasFreeTier at most once, and up to 4 feature claims.
- Only return fields directly supported by evidence. Return an empty claims array when evidence is insufficient.
- Do not infer plan prices, free-tier limits, or features from the current values alone.`
}

function parseJson(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('工具证据 Agent 未返回 JSON')
  return JSON.parse(raw.slice(start, end + 1))
}

export function validateToolClaims(text, tool, sources) {
  const json = parseJson(text)
  const sourceMap = new Map(sources.map(source => [source.url, source]))
  const seen = new Set()
  const valid = []
  let rejected = 0
  for (const claim of Array.isArray(json.claims) ? json.claims : []) {
    const field = String(claim?.field || '')
    const source = sourceMap.get(String(claim?.source_url || ''))
    const evidence = normalizeText(claim?.evidence).slice(0, 700)
    const value = field === 'hasFreeTier' ? claim?.value : normalizeText(claim?.value)
    const key = `${field}:${JSON.stringify(value)}`
    const allowedField = ['pricingSummary', 'pricingModel', 'hasFreeTier', 'feature'].includes(field)
    const validValue = field === 'hasFreeTier'
      ? typeof value === 'boolean'
      : typeof value === 'string' && value.length >= 2 && value.length <= (field === 'pricingSummary' ? 450 : 200)
    if (!allowedField || !source || !isOfficialUrl(claim.source_url, tool) || evidence.length < 20
      || !normalizeText(source.text).includes(evidence) || !validValue || seen.has(key)) {
      rejected++
      continue
    }
    seen.add(key)
    valid.push({ field, value, source_url: source.url, evidence })
  }
  return { valid, rejected }
}

export function buildVerifiedToolUpdate(tool, claims, { now = new Date() } = {}) {
  if (!claims.length) return null
  const changes = {}
  for (const claim of claims) {
    if (claim.field !== 'feature') changes[claim.field] = claim.value
  }
  const features = claims.filter(claim => claim.field === 'feature').map(claim => claim.value)
  if (features.length >= 2) changes.features = features.slice(0, 6)
  const verificationSources = claims
    .filter((claim, index) => claims.findIndex(other => other.source_url === claim.source_url) === index)
    .map(claim => ({ url: claim.source_url, evidence: claim.evidence }))
  return {
    changes,
    lastVerified: now.toISOString().slice(0, 10),
    verificationSummary: `Verified ${claims.length} pricing or feature ${claims.length === 1 ? 'claim' : 'claims'} against ${verificationSources.length} official ${verificationSources.length === 1 ? 'source' : 'sources'}.`,
    verificationSources,
  }
}

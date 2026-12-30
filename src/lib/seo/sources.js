import { fetchTrendingAiRepos } from '../github.js'
import { AI_RELEVANCE_RE, isAiRelatedText, toSearchPhrase } from './intent.js'
import { isDirectHttpUrl, isGoodSearchKeyword } from './topics.js'

const USER_AGENT = 'AIWatcher/1.0 (+https://www.zkwatcher.top)'

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function decodeXml(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function xmlTag(entry, tag) {
  return String(entry || '').match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] || ''
}

function firstDirectLink(entry) {
  const links = [...String(entry || '').matchAll(/<link\b([^>]*?)\/?>/gi)]
    .map(match => ({
      attrs: match[1],
      href: match[1].match(/\bhref="([^"]+)"/i)?.[1] || '',
    }))
    .map(l => ({ rel: l.attrs.match(/\brel="([^"]+)"/i)?.[1] || '', href: decodeXml(l.href) }))
    .filter(l => /^https?:\/\//i.test(l.href) && !l.href.includes('/feed'))
  return (links.find(l => l.rel === 'alternate') || links[0])?.href || ''
}

export function parseArxivFeed(xml) {
  return String(xml || '').split(/<entry(?:\s[^>]*)?>/).slice(1).map(entry => ({
    title: cleanText(decodeXml(xmlTag(entry, 'title'))),
    source: 'arXiv',
    url: cleanText(xmlTag(entry, 'id')).replace(/^http:/, 'https:'),
    publishedAt: Date.parse(xmlTag(entry, 'published')) || null,
    summary: cleanText(decodeXml(xmlTag(entry, 'summary'))).slice(0, 1600),
    heat: 'arXiv preprint',
    relevant: true,
  })).filter(item => item.title && item.url)
}

export function normalizeHackerNews(data) {
  return (data?.hits || []).map(hit => ({
    title: cleanText(hit.title),
    source: 'Hacker News',
    url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
    publishedAt: Date.parse(hit.created_at) || null,
    heat: `${Number(hit.points) || 0} points · ${Number(hit.num_comments) || 0} comments`,
  })).filter(item => item.title)
}

export function parseGdeltDate(value) {
  const match = String(value || '').match(/^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})Z?$/)
  if (match) return Date.UTC(...match.slice(1).map((part, index) => Number(part) - (index === 1 ? 1 : 0)))
  return Date.parse(value) || null
}

export function normalizeGdelt(data) {
  return (data?.articles || []).map(article => ({
    title: cleanText(article.title),
    source: cleanText(article.domain) || 'GDELT',
    // group 用于来源轮转：GDELT 每条来自不同域名，按域名分桶会把它拆成几十个「来源」而挤掉别人
    group: 'GDELT',
    url: String(article.url || ''),
    publishedAt: parseGdeltDate(article.seendate),
    heat: 'via GDELT',
    // 不再 blanket relevant=true：检索词命中正文但标题与 AI 无关的稿件必须被标题 AI 过滤拦下
  })).filter(item => item.title && item.url)
}

async function fetchHackerNewsTopics() {
  const sinceSeconds = Math.floor((Date.now() - 48 * 3600_000) / 1000)
  const urls = [
    'https://hn.algolia.com/api/v1/search?tags=front_page',
    `https://hn.algolia.com/api/v1/search?tags=story&numericFilters=${encodeURIComponent(`points>=30,created_at_i>${sinceSeconds}`)}&hitsPerPage=60`,
  ]
  const settled = await Promise.allSettled(urls.map(url => fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(6000),
  }).then(res => (res.ok ? res.json() : { hits: [] }))))
  const seen = new Set()
  const hits = []
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue
    for (const hit of result.value.hits || []) {
      const key = hit.objectID || hit.title
      if (!key || seen.has(key)) continue
      seen.add(key)
      hits.push(hit)
    }
  }
  return normalizeHackerNews({ hits })
}

async function fetchArxivTopics() {
  const params = new URLSearchParams({
    search_query: '(cat:cs.AI OR cat:cs.LG OR cat:cs.CL)',
    sortBy: 'submittedDate', sortOrder: 'descending', start: '0', max_results: '6',
  })
  const res = await fetch(`https://export.arxiv.org/api/query?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) return []
  return parseArxivFeed(await res.text())
}

async function fetchGdeltTopics() {
  const params = new URLSearchParams({
    query: '("artificial intelligence" OR OpenAI OR Anthropic) sourcelang:english',
    mode: 'artlist', format: 'json', maxrecords: '12', timespan: '24h', sort: 'datedesc',
  })
  const res = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return []
  return normalizeGdelt(await res.json())
}

async function fetchGithubTopics() {
  const repos = await fetchTrendingAiRepos({ limit: 8 })
  return repos.map(repo => ({
    title: `${repo.fullName}: ${repo.description || 'open-source AI project'}`.slice(0, 160),
    searchQuery: `${repo.name} AI`.slice(0, 80),
    source: 'GitHub',
    url: repo.url,
    publishedAt: Date.parse(repo.createdAt) || null,
    summary: repo.description,
    heat: `${repo.stars.toLocaleString('en-US')} stars`,
    relevant: true,
    kind: 'repo',
  }))
}

// Google News RSS：按具体实体/高意图主题查英文新闻，反映英文世界正在讨论什么。
const GOOGLE_NEWS_QUERIES = [
  'OpenAI OR ChatGPT when:2d',
  'Anthropic OR Claude when:2d',
  'Gemini OR "Google AI" when:2d',
  'DeepSeek OR Qwen OR Llama when:2d',
  '"AI coding" OR Cursor OR "GitHub Copilot" when:2d',
  '"AI agent" OR "AI agents" when:2d',
  'Midjourney OR Sora OR Runway OR ElevenLabs when:2d',
  '"AI pricing" OR "AI subscription" OR "open source AI" when:2d',
]

export function parseGoogleNewsFeed(xml) {
  return String(xml || '').split(/<item(?:\s[^>]*)?>/).slice(1).map(item => {
    const rawTitle = cleanText(decodeXml(xmlTag(item, 'title')))
    const publisher = cleanText(decodeXml(xmlTag(item, 'source')))
    // Google News 标题固定以「 - 媒体名」结尾，去掉后才是干净标题
    const title = publisher && rawTitle.endsWith(' - ' + publisher)
      ? rawTitle.slice(0, -(publisher.length + 3)).trim()
      : rawTitle
    return {
      title,
      source: publisher || 'Google News',
      // 同一来源的几十条来自不同媒体，分组名固定，轮转时才算一个来源
      group: 'Google News',
      url: cleanText(decodeXml(xmlTag(item, 'link'))),
      publishedAt: Date.parse(xmlTag(item, 'pubDate')) || null,
      heat: 'via Google News',
      kind: 'news',
    }
  }).filter(item => item.title && item.url)
}

async function fetchGoogleNewsTopics() {
  const feeds = await Promise.allSettled(GOOGLE_NEWS_QUERIES.map(async query => {
    const params = new URLSearchParams({ q: query, hl: 'en-US', gl: 'US', ceid: 'US:en' })
    const res = await fetch('https://news.google.com/rss/search?' + params, {
      headers: { 'User-Agent': USER_AGENT },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    return parseGoogleNewsFeed(await res.text())
  }))
  return feeds.flatMap(feed => (feed.status === 'fulfilled' ? feed.value : []))
}

/** Google Trends 美国每日搜索趋势 RSS：title 本身就是用户真实输入的搜索词，并附带媒体直链。 */
export function parseGoogleTrendsFeed(xml) {
  return String(xml || '').split(/<item(?:\s[^>]*)?>/).slice(1).map(item => {
    const query = cleanText(decodeXml(xmlTag(item, 'title')))
    const traffic = cleanText(decodeXml(xmlTag(item, 'ht:approx_traffic')))
    const newsBlocks = item.match(/<ht:news_item(?:\s[^>]*)?>[\s\S]*?<\/ht:news_item>/gi) || []
    const news = newsBlocks.map(block => ({
      title: cleanText(decodeXml(xmlTag(block, 'ht:news_item_title'))),
      url: cleanText(decodeXml(xmlTag(block, 'ht:news_item_url'))),
    })).filter(n => n.title)
    const directNewsUrl = news.find(n => isDirectHttpUrl(n.url))?.url || ''
    const summary = news.slice(0, 4).map(n => n.title).join(' | ')
    return {
      title: query,
      searchQuery: query,
      source: 'Google Trends US',
      group: 'Google Trends',
      url: directNewsUrl || 'https://trends.google.com/trending/rss?geo=US',
      publishedAt: Date.parse(xmlTag(item, 'pubDate')) || null,
      heat: traffic ? `${traffic} searches (Google Trends US)` : 'Google Trends US',
      summary,
      kind: 'search-trend',
    }
  }).filter(item => item.title)
}

async function fetchGoogleTrendsTopics() {
  const res = await fetch('https://trends.google.com/trending/rss?geo=US', {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 1800 },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return []
  // 泛热搜里非 AI 占绝大多数：歧义名称（如 Sora）还需第二个 AI 技术上下文。
  return parseGoogleTrendsFeed(await res.text())
    .filter(item => isAiRelatedText(`${item.title} ${item.summary}`))
    .map(item => ({ ...item, relevant: true }))
}

/** Hugging Face 7 日热度模型：开发者正在搜索/部署的真实新模型，查询词直接用具体模型名。 */
export function normalizeHuggingFaceModels(models) {
  const items = []
  for (const model of Array.isArray(models) ? models : []) {
    const id = String(model?.id || '').trim()
    if (!id || !id.includes('/')) continue
    // GGUF/去审查微调常是同基座的几十个重复量化版，挤占选题位
    if (/gguf|abliterated|uncensored|exl2/i.test(id)) continue
    const short = id.split('/').pop().replace(/-(\d{4})$/, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
    if (!isGoodSearchKeyword(short, { requireAi: false })) continue
    const likes = Number(model.likes) || 0
    const downloads = Number(model.downloads) || 0
    const pipeline = String(model.pipeline_tag || 'machine learning').replace(/-/g, ' ')
    const summary = `${id} is a trending ${pipeline} model on Hugging Face with ${likes.toLocaleString('en-US')} likes and ${downloads.toLocaleString('en-US')} downloads.`
    items.push({
      title: `${id} — ${pipeline} model`,
      searchQuery: short,
      source: 'Hugging Face',
      group: 'Hugging Face',
      url: `https://huggingface.co/${id}`,
      publishedAt: Date.parse(model.createdAt) || null,
      heat: `${likes.toLocaleString('en-US')} likes · ${downloads.toLocaleString('en-US')} downloads on Hugging Face`,
      summary,
      relevant: true,
      kind: 'model',
    })
  }
  return items
}

async function fetchHuggingFaceTopics() {
  const res = await fetch('https://huggingface.co/api/models?sort=likes7d&direction=-1&limit=24', {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return []
  return normalizeHuggingFaceModels(await res.json())
}

/** Product Hunt 每日新品 feed（Atom）：只保留文案命中 AI 的新工具，关键词用「产品名 + AI」。 */
export function parseProductHuntFeed(xml) {
  return String(xml || '').split(/<entry(?:\s[^>]*)?>/).slice(1).map(entry => {
    const productName = cleanText(decodeXml(xmlTag(entry, 'title')))
    const url = cleanText(firstDirectLink(entry))
    const rawContent = decodeXml(xmlTag(entry, 'content'))
    const firstParagraph = rawContent.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || rawContent
    const tagline = cleanText(decodeXml(firstParagraph.replace(/<[^>]+>/g, ' ')))
    const publishedAt = Date.parse(xmlTag(entry, 'published') || xmlTag(entry, 'updated')) || null
    return { productName, tagline, url, publishedAt }
  }).filter(item => item.productName && item.tagline && item.url)
}

async function fetchProductHuntTopics() {
  const res = await fetch('https://www.producthunt.com/feed', {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/atom+xml, application/xml' },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) return []
  return parseProductHuntFeed(await res.text())
    .filter(item => AI_RELEVANCE_RE.test(`${item.productName} ${item.tagline}`))
    .map(item => {
      const searchQuery = toSearchPhrase(item.productName) ? item.productName : `${item.productName} AI`
      return {
        title: `${item.productName} — ${item.tagline}`.slice(0, 170),
        searchQuery,
        source: 'Product Hunt',
        group: 'Product Hunt',
        url: item.url,
        publishedAt: item.publishedAt,
        summary: `${item.productName}: ${item.tagline}`,
        heat: 'Product Hunt daily launch',
        relevant: true,
        kind: 'product',
      }
    })
}

export function normalizeAutocompleteResponse(data) {
  if (!Array.isArray(data) || !Array.isArray(data[1])) return []
  return data[1].map(s => cleanText(s)).filter(Boolean)
}

async function fetchAutocompleteSuggestions(seed, fetchImpl = fetch) {
  const params = new URLSearchParams({ client: 'firefox', hl: 'en', gl: 'us', q: seed })
  const res = await fetchImpl(`https://suggestqueries.google.com/complete/search?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
    next: { revalidate: 21600 },
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) return []
  return normalizeAutocompleteResponse(await res.json())
}

/**
 * 拉真实搜索联想词作为常青长尾关键词候选：带价格/对比/替代/免费等购买或问题意图，
 * 过滤 no-filter/破解/login/纯论坛词与低 CPC 地区词。
 */
export async function fetchAutocompleteKeywords({ seeds = [], limit = 30, fetchImpl = fetch } = {}) {
  const settled = await Promise.allSettled(seeds.map(seed => fetchAutocompleteSuggestions(seed, fetchImpl)))
  const seen = new Set()
  const out = []
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue
    for (const query of result.value) {
      const key = query.toLowerCase()
      if (seen.has(key) || !isGoodSearchKeyword(query)) continue
      seen.add(key)
      out.push({ keyword: query, searchQuery: query, source: 'Google Autocomplete' })
      if (out.length >= limit) return out
    }
  }
  return out
}

// 搜索需求优先：真实热搜/英文新闻、开发者讨论（HN）、热门模型/新品；纯最新 arXiv 论文标题几乎无人搜，不进热点轮转。
export const EXTERNAL_SOURCES = [
  fetchGoogleTrendsTopics,
  fetchGoogleNewsTopics,
  fetchHackerNewsTopics,
  fetchHuggingFaceTopics,
  fetchProductHuntTopics,
  fetchGithubTopics,
  fetchGdeltTopics,
]

export { fetchArxivTopics }

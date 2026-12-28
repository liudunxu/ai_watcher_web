import { TOOLS } from './toolsData.js'

const NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  hellip: '…',
  mdash: '—',
  ndash: '–',
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);?/g, (_, dec) => {
      const code = Number(dec)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m)
}

function stripTags(text) {
  return String(text || '').replace(/<[^>]*>/g, '')
}

function plainText(text) {
  return decodeEntities(stripTags(text)).replace(/\s+/g, ' ').trim()
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function slugifyHeading(text) {
  const slug = plainText(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'section'
}

const MIN_CANDIDATE_LEN = 4
const AMBIGUOUS_CANDIDATES = new Set(['Continue', 'Bolt'])

function isAllowedCandidate(phrase) {
  if (!phrase || AMBIGUOUS_CANDIDATES.has(phrase)) return false
  if (phrase.length >= MIN_CANDIDATE_LEN) return true
  return phrase.length === 3 && /^[A-Z0-9]{3}$/.test(phrase)
}

function candidatesForTool(tool) {
  const raw = [
    tool.name,
    ...(Array.isArray(tool.aliases) ? tool.aliases : []),
    typeof tool.name === 'string' ? tool.name.replace(/\s*\([^)]*\)\s*/g, ' ').trim() : '',
  ]
  const seen = new Set()
  const out = []
  for (const item of raw) {
    const phrase = typeof item === 'string' ? item.trim() : ''
    if (!phrase || seen.has(phrase) || !isAllowedCandidate(phrase)) continue
    seen.add(phrase)
    out.push(phrase)
  }
  return out
}

const PHRASE_TO_TOOL = new Map()
for (const tool of TOOLS) {
  for (const phrase of candidatesForTool(tool)) {
    if (!PHRASE_TO_TOOL.has(phrase)) PHRASE_TO_TOOL.set(phrase, tool)
  }
}
const ALL_PHRASES = [...PHRASE_TO_TOOL.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b))
const BODY_LINK_RE = new RegExp(
  `(^|[^A-Za-z0-9])(${ALL_PHRASES.map(escapeRegExp).join('|')})(?![A-Za-z0-9])`,
  'gm'
)
const PROTECTED_BLOCKS_RE = /(<a\b[^>]*>[\s\S]*?<\/a>|<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>|<pre\b[^>]*>[\s\S]*?<\/pre>|<code\b[^>]*>[\s\S]*?<\/code>|<figcaption\b[^>]*>[\s\S]*?<\/figcaption>)/gi
const HTML_TAG_RE = /(<[^>]+>)/g

function replaceTextNodesOutsideProtected(html, replacer) {
  const segments = String(html || '').split(PROTECTED_BLOCKS_RE)
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment
      return segment
        .split(HTML_TAG_RE)
        .map((piece, pieceIndex) => (pieceIndex % 2 === 1 ? piece : replacer(piece)))
        .join('')
    })
    .join('')
}

function countOccurrence(regex, text) {
  regex.lastIndex = 0
  const match = regex.exec(text)
  regex.lastIndex = 0
  return match ? match.index : -1
}

export function injectInternalLinks(html, options = {}) {
  const maxLinks = Number.isInteger(options.maxLinks) ? options.maxLinks : 3
  const linkedSlugs = options.linkedSlugs || []
  const usedSlugs = new Set(linkedSlugs)
  let count = 0

  return replaceTextNodesOutsideProtected(html, (text) => {
    if (count >= maxLinks) return text
    BODY_LINK_RE.lastIndex = 0
    return text.replace(BODY_LINK_RE, (match, prefix, phrase) => {
      const tool = PHRASE_TO_TOOL.get(phrase)
      if (!tool || usedSlugs.has(tool.slug) || count >= maxLinks) return match
      usedSlugs.add(tool.slug)
      if (!linkedSlugs.includes(tool.slug)) linkedSlugs.push(tool.slug)
      count += 1
      return `${prefix}<a href="/tools/${tool.slug}">${phrase}</a>`
    })
  })
}

function findRelevantTools({ html, keyword = '', title = '', linkedSlugs = [] }) {
  const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)
  const h1Text = h1Match ? plainText(h1Match[1]) : ''
  const contextText = `${keyword || ''} ${title || h1Text}`.trim()
  const bodyText = plainText(html)
  const results = []
  const seen = new Set()

  const addTool = (tool) => {
    if (!tool || seen.has(tool.slug) || results.length >= 4) return
    seen.add(tool.slug)
    results.push(tool)
  }

  if (contextText) {
    const contextHits = []
    for (const tool of TOOLS) {
      const phrases = candidatesForTool(tool)
      let bestPos = -1
      for (const phrase of phrases) {
        const pos = countOccurrence(new RegExp(`(?:^|[^A-Za-z0-9])${escapeRegExp(phrase)}(?![A-Za-z0-9])`, 'i'), contextText)
        if (pos !== -1 && (bestPos === -1 || pos < bestPos)) bestPos = pos
      }
      if (bestPos !== -1) contextHits.push({ tool, bestPos })
    }
    contextHits.sort((a, b) => a.bestPos - b.bestPos)
    for (const hit of contextHits) addTool(hit.tool)
  }

  for (const slug of linkedSlugs) {
    addTool(TOOLS.find((t) => t.slug === slug))
  }

  for (const tool of TOOLS) {
    if (results.length >= 4) break
    if (seen.has(tool.slug)) continue
    const found = candidatesForTool(tool).some((phrase) =>
      new RegExp(`(?:^|[^A-Za-z0-9])${escapeRegExp(phrase)}(?![A-Za-z0-9])`).test(bodyText)
    )
    if (found) addTool(tool)
  }

  return results
}

export function enhanceArticleHtml(html, options = {}) {
  const source = String(html || '')
  const toc = []
  const usedIds = new Set()
  const baseCounts = new Map()

  const withIds = source.replace(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi, (block) => {
    const openMatch = /^<h2\b[^>]*>/i.exec(block)
    const openTag = openMatch ? openMatch[0] : '<h2>'
    const inner = block.slice(openTag.length, -5)
    const text = plainText(inner)
    const base = slugifyHeading(inner)
    let n = (baseCounts.get(base) || 0) + 1
    let id = n === 1 ? base : `${base}-${n}`
    while (usedIds.has(id)) {
      n += 1
      id = `${base}-${n}`
    }
    baseCounts.set(base, n)
    usedIds.add(id)
    toc.push({ id, text })

    const cleanOpen = openTag.replace(/\s+id\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    const newOpen = `${cleanOpen.slice(0, -1)} id="${id}">`
    return `${newOpen}${block.slice(openTag.length)}`
  })

  const linkedSlugs = []
  const enhancedHtml = injectInternalLinks(withIds, { linkedSlugs })

  const h2Positions = []
  const h2Re = /<h2\b/gi
  let m
  while ((m = h2Re.exec(enhancedHtml)) !== null) h2Positions.push(m.index)

  let parts = [enhancedHtml, '']
  if (h2Positions.length >= 2) {
    const splitAt = Math.min(Math.max(1, Math.floor(h2Positions.length / 2)), h2Positions.length - 1)
    const pos = h2Positions[splitAt]
    parts = [enhancedHtml.slice(0, pos), enhancedHtml.slice(pos)]
  }

  const matchedTools = findRelevantTools({
    html: withIds,
    keyword: options.keyword || '',
    title: options.title || '',
    linkedSlugs,
  })

  return { html: enhancedHtml, toc, parts, matchedTools }
}

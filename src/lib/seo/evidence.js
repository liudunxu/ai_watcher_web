function parseJson(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('证据包未返回 JSON')
  return JSON.parse(raw.slice(start, end + 1))
}

function stringList(value, limit = 6) {
  return (Array.isArray(value) ? value : [])
    .map(item => String(item || '').trim())
    .filter(Boolean)
    .slice(0, limit)
}

export function buildEvidencePrompt({ keyword, userContent = '', research = '', targetQuery = '', kind = '' }) {
  const source = [userContent, research].filter(Boolean).join('\n\n').slice(0, 14000)
  return `You are the research editor for an AI tools article. Build a compact evidence pack before writing.

Target keyword: ${keyword}
Target search query: ${targetQuery || keyword}
Article type: ${kind || 'informational'}

Source material:
${source || '(no source material supplied)'}

Rules:
- Use only facts supported by the supplied material.
- Every claim source_url must appear literally in the material. Never create or guess URLs.
- Include exact short evidence excerpts for prices, dates, versions, benchmarks, limits, and product capabilities.
- Put important missing information in unknowns. Do not fill gaps with guesses.
- must_answer should describe 3-5 reader questions required to satisfy the search intent.

Return STRICT JSON only:
{
  "search_intent": "one sentence describing the reader task",
  "claims": [{"fact":"supported fact","source_url":"exact supplied URL","evidence":"short exact supporting excerpt"}],
  "unknowns": ["important unavailable fact"],
  "must_answer": ["reader question"],
  "internal_links": ["only relevant existing AIWatcher paths such as /tools/chatgpt or /compare"]
}`
}

export function parseEvidencePack(text, { sourceText = '' } = {}) {
  const json = parseJson(text)
  const searchIntent = String(json.search_intent || '').trim().slice(0, 500)
  if (!searchIntent) throw new Error('证据包缺少 search_intent')
  const claims = (Array.isArray(json.claims) ? json.claims : [])
    .map(claim => ({
      fact: String(claim?.fact || '').trim().slice(0, 500),
      source_url: String(claim?.source_url || '').trim(),
      evidence: String(claim?.evidence || '').trim().slice(0, 700),
    }))
    .filter(claim => claim.fact && claim.evidence && /^https?:\/\//i.test(claim.source_url) && sourceText.includes(claim.source_url))
    .slice(0, 12)
  return {
    search_intent: searchIntent,
    claims,
    unknowns: stringList(json.unknowns),
    must_answer: stringList(json.must_answer, 5),
    internal_links: stringList(json.internal_links, 4).filter(path => /^\/[a-z0-9][a-z0-9/-]*$/i.test(path)),
  }
}

export async function createEvidencePack(input, { generateText } = {}) {
  const sourceText = [input.userContent, input.research].filter(Boolean).join('\n\n')
  try {
    if (typeof generateText !== 'function') throw new Error('未提供证据包模型')
    const text = await generateText(buildEvidencePrompt(input), { maxTokens: 1600, budgetMs: 8000 })
    if (!text) throw new Error('证据包模型无响应')
    const pack = parseEvidencePack(text, { sourceText })
    return { ...pack, status: 'ready' }
  } catch (error) {
    return {
      status: 'degraded',
      error: String(error?.message || 'unknown').slice(0, 160),
      search_intent: input.targetQuery || input.keyword,
      claims: [],
      unknowns: [],
      must_answer: [],
      internal_links: [],
    }
  }
}

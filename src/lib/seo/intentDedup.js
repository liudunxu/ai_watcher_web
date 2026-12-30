import { generateModelText } from './generator.js'

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'best', 'better', 'for', 'free', 'from', 'guide', 'how', 'in', 'is', 'of', 'on', 'or', 'the', 'to', 'top', 'use', 'using', 'what', 'with', 'your',
  'ai', 'tool', 'tools', 'review', 'pricing', 'alternative', 'alternatives',
])

function intentTokens(value) {
  return new Set(String(value || '')
    .toLowerCase()
    .replace(/prompts\b/g, 'prompt')
    .replace(/models\b/g, 'model')
    .split(/[^a-z0-9]+/)
    .filter(token => token.length > 1 && !STOP_WORDS.has(token)))
}

export function findIntentNeighbors(keyword, existingKeywords, { limit = 4 } = {}) {
  const base = intentTokens(keyword)
  if (!base.size) return []
  const unique = [...new Set(existingKeywords.map(value => String(value || '').trim()).filter(Boolean))]
  return unique
    .filter(value => value.toLowerCase() !== String(keyword || '').toLowerCase())
    .map(value => {
      const tokens = intentTokens(value)
      const intersection = [...base].filter(token => tokens.has(token)).length
      const coverage = intersection / base.size
      const precision = tokens.size ? intersection / tokens.size : 0
      return { keyword: value, score: coverage * 0.7 + precision * 0.3 }
    })
    .filter(item => item.score >= 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(item => item.keyword)
}

export function buildIntentDedupPrompt(candidates) {
  return `You classify search intent for an AI tools website. Compare each candidate only with its supplied neighbors.

Decisions:
- same_intent: a new page would target essentially the same reader task as the neighbor. Choose the existing neighbor as canonical_keyword.
- complementary: the topics overlap but the new page needs a clearly different angle. Set canonical_keyword to the closest neighbor and angle to a specific differentiated reader task.
- distinct: the reader task is meaningfully different.

Examples:
- "prompt engineering guide" vs "how to write better AI prompts" = same_intent.
- "Midjourney prompts for product photography" vs "prompt engineering guide" = complementary or distinct, depending on the neighbor's actual scope.
- "ChatGPT pricing" vs "Claude pricing" = distinct.

Candidates:
${JSON.stringify(candidates)}

Return STRICT JSON only:
{"decisions":[{"keyword":"exact candidate keyword","decision":"same_intent | complementary | distinct","canonical_keyword":"existing neighbor or empty","angle":"required for complementary, otherwise empty","reason":"short English reason"}]}
Include every candidate exactly once.`
}

function parseJson(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('意图去重未返回 JSON')
  return JSON.parse(raw.slice(start, end + 1))
}

export function parseIntentDedupResponse(text, candidates) {
  const json = parseJson(text)
  const answers = new Map((Array.isArray(json.decisions) ? json.decisions : [])
    .map(item => [String(item?.keyword || '').toLowerCase(), item]))
  return candidates.map(candidate => {
    const answer = answers.get(candidate.keyword.toLowerCase())
    const decision = answer?.decision
    const canonical = String(answer?.canonical_keyword || '')
    const canonicalIsNeighbor = candidate.neighbors.some(value => value.toLowerCase() === canonical.toLowerCase())
    if (!['same_intent', 'complementary', 'distinct'].includes(decision)) {
      return { keyword: candidate.keyword, decision: 'distinct', reason: 'missing or invalid model decision' }
    }
    if (decision === 'same_intent' && !canonicalIsNeighbor) {
      return { keyword: candidate.keyword, decision: 'distinct', reason: 'invalid canonical neighbor rejected' }
    }
    return {
      keyword: candidate.keyword,
      decision,
      canonicalKeyword: canonicalIsNeighbor ? canonical : '',
      angle: decision === 'complementary' ? String(answer?.angle || '').slice(0, 400) : '',
      reason: String(answer?.reason || '').slice(0, 240),
    }
  })
}

export async function classifyIntentNeighbors(candidates) {
  const text = await generateModelText(buildIntentDedupPrompt(candidates), { maxTokens: 1600, budgetMs: 5000 })
  if (!text) throw new Error('意图去重模型无响应')
  return parseIntentDedupResponse(text, candidates)
}

export async function deduplicateQueue(queue, existingKeywords, { classify = classifyIntentNeighbors } = {}) {
  const candidates = queue.map(row => ({
    keyword: row.keyword,
    neighbors: findIntentNeighbors(row.keyword, existingKeywords),
  })).filter(item => item.neighbors.length > 0)
  if (!candidates.length) return { queue, skipped: [], decisions: [], status: 'no-neighbors' }

  let decisions
  try {
    decisions = await classify(candidates)
  } catch (error) {
    return { queue, skipped: [], decisions: [], status: 'degraded', error: String(error?.message || 'unknown').slice(0, 160) }
  }

  const byKeyword = new Map(decisions.map(item => [item.keyword.toLowerCase(), item]))
  const skipped = []
  const kept = []
  for (const row of queue) {
    const decision = byKeyword.get(row.keyword.toLowerCase())
    if (decision?.decision === 'same_intent') {
      skipped.push({ ...row, ...decision })
      continue
    }
    kept.push(decision?.decision === 'complementary'
      ? { ...row, intentAngle: decision.angle, canonicalKeyword: decision.canonicalKeyword, dedupReason: decision.reason }
      : row)
  }
  return { queue: kept, skipped, decisions, status: 'classified' }
}

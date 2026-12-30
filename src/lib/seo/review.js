import { askDecisions, canSpendFreeQuota, getFreeQuota } from '../decision.js'
import { callFallback } from './generator.js'

export const DEFAULT_REVIEW_MODEL = 'perplexity/pplx-decider-v1.3:free'
export const DEFAULT_QUOTA_RESERVE = 15

const STATE_MAX = 12_000
const TITLES_RE = /^[ \t]*<!--\s*titles:\s*(.+?)\s*-->[ \t]*$/im
const H1_RE = /^#\s+\S.*$/m
const OFFER_KEYS = ['cloud-gpu', 'ai-tool-referral', 'ai-book', 'llm-book', 'prompt-book', 'none']

export function parseTitleCandidates(content) {
  const text = String(content || '')
  const match = TITLES_RE.exec(text)
  if (!match) return { titles: [], content: text }
  const titles = match[1]
    .split('|')
    .map(title => title.replace(/[#*"]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 4)
  return { titles, content: text.replace(match[0], '').replace(/\n{3,}/g, '\n\n').trim() }
}

export function firstH1Title(content) {
  const match = H1_RE.exec(String(content || ''))
  return match ? match[0].replace(/^#\s+/, '').trim() : ''
}

export function buildReviewQuestions({ titles, keyword }) {
  const questions = {
    invented_claims: {
      type: 'noul',
      instructions: 'True if the article states specific numbers, prices, benchmark results, dates, availability, or quotes that the source material does not support and that look invented.',
      criteria: {
        true: 'The article presents unsupported specifics as facts.',
        false: 'Every specific claim is either supported by the source material or clearly hedged.',
      },
    },
    topic_fit: {
      type: 'noul',
      instructions: 'True if the article is substantively about artificial intelligence, AI models or tools, AI software development, or the AI industry. An ambiguous name such as Sora alone is insufficient when the article is actually about wrestling, sports, medicine, entertainment, or another unrelated topic.',
      criteria: {
        true: 'The article directly serves readers interested in AI and remains on that topic throughout.',
        false: 'The article is primarily about a non-AI topic, even if a person, product, or unrelated term shares a name with an AI product.',
      },
    },
    intent_satisfaction: {
      type: 'noul',
      instructions: 'True if the title, introduction, main sections and conclusion directly satisfy the target keyword and the reader task, including any differentiated angle supplied to the writer.',
      criteria: {
        true: 'A searcher gets a complete, focused answer without needing a different article for the main task.',
        false: 'The article is generic, drifts to another intent, or leaves the main reader question unanswered.',
      },
    },
    original_value: {
      type: 'score',
      instructions: 'How much useful value does this article add beyond generic text that could be written without the supplied evidence?',
      criteria: [
        'Generic overview with little evidence or practical guidance',
        'Useful synthesis with concrete sourced details and reader-specific recommendations',
        'Distinctive, highly actionable analysis with strong evidence and original structure or testing',
      ],
    },
    offer_fit: {
      type: 'choice',
      instructions: 'Which monetization placement best fits this article?',
      criteria: {
        'cloud-gpu': 'Cloud GPU or compute hosting for training, fine-tuning, or running models',
        'ai-tool-referral': 'A specific AI software tool the reader would want to try',
        'ai-book': 'A beginner-friendly book about artificial intelligence',
        'llm-book': 'A book about deep learning or large language models',
        'prompt-book': 'A book about prompt engineering',
        none: 'None of these placements fits the article',
      },
    },
    commercial_intent: {
      type: 'score',
      instructions: 'How close is the reader of this article to buying or signing up for something?',
      criteria: [
        'Informational: the reader only wants to understand or learn',
        'Consideration: the reader is comparing options, tools, or prices',
        'Transactional: the reader wants to sign up, buy, or subscribe now',
      ],
    },
  }
  if (titles.length >= 2) {
    questions.title_pick = {
      type: 'choice',
      instructions: `Which headline would earn the most clicks from someone searching Google for "${keyword}"?`,
      criteria: Object.fromEntries(titles.map((title, index) => [`t${index + 1}`, title])),
    }
  }
  return questions
}

export function parseReviewAnswers(answers, { titles = [] } = {}) {
  if (!answers || typeof answers !== 'object') return null
  const result = {}
  const pick = answers.title_pick
  if (pick?.type === 'choice' && typeof pick.choice === 'string') {
    const index = Number(pick.choice.replace(/^t/, '')) - 1
    if (Number.isInteger(index) && titles[index]) result.title = titles[index]
  }
  const invented = answers.invented_claims
  if (invented?.type === 'noul' && typeof invented.noul === 'number') {
    result.inventedRisk = Number(invented.noul.toFixed(3))
  }
  const topicFit = answers.topic_fit
  if (topicFit?.type === 'noul' && typeof topicFit.noul === 'number') {
    result.topicFit = Number(topicFit.noul.toFixed(3))
  }
  const intentSatisfaction = answers.intent_satisfaction
  if (intentSatisfaction?.type === 'noul' && typeof intentSatisfaction.noul === 'number') {
    result.intentSatisfaction = Number(intentSatisfaction.noul.toFixed(3))
  }
  const originalValue = answers.original_value
  if (originalValue?.type === 'score' && typeof originalValue.score === 'number') {
    result.originalValue = Number(originalValue.score.toFixed(2))
  }
  const offer = answers.offer_fit
  if (offer?.type === 'choice' && OFFER_KEYS.includes(offer.choice)) result.offer = offer.choice
  const intent = answers.commercial_intent
  if (intent?.type === 'score' && typeof intent.score === 'number') {
    result.commercialIntent = Number(intent.score.toFixed(2))
  }
  return Object.keys(result).length ? result : null
}

async function reviewWithDecisions({ keyword, content, titles = [], userContent = '', research = '' }, {
  env = process.env,
  fetchImpl = fetch,
  model = env.DECISION_REVIEW_MODEL || DEFAULT_REVIEW_MODEL,
  reserve = Number(env.DECISION_QUOTA_RESERVE ?? DEFAULT_QUOTA_RESERVE),
} = {}) {
  try {
    const parsed = parseTitleCandidates(content)
    const body = parsed.content
    const candidates = [...new Set([firstH1Title(body), ...titles, ...parsed.titles].filter(Boolean))].slice(0, 4)
    const quota = await getFreeQuota({ env, fetchImpl })
    if (!canSpendFreeQuota(quota, reserve)) return { skipped: 'quota-reserve', model }
    const { answers } = await askDecisions({
      model,
      state: JSON.stringify({
        keyword,
        sourceMaterial: [userContent, research && `Web research snippets:\n${research}`].filter(Boolean).join('\n\n').slice(0, 6000) || null,
        article: body.slice(0, STATE_MAX),
      }),
      questions: buildReviewQuestions({ titles: candidates, keyword }),
      env,
      fetchImpl,
    })
    const review = parseReviewAnswers(answers, { titles: candidates })
    return review ? { model, ...review } : { skipped: 'no-answers', model }
  } catch (error) {
    console.warn('[Review] 决策评审失败(忽略):', error?.message)
    return { skipped: 'error', error: String(error?.message || 'unknown').slice(0, 120) }
  }
}

const clamp01 = value => Math.min(Math.max(Number(value) || 0, 0), 1)

/**
 * DeepSeek 兜底评审：Decisions 免费额度不足/失败时走 MiniMax → DeepSeek，不整篇跳过。
 * 一次普通对话调用，要求严格 JSON，字段与 parseReviewAnswers 的输出对齐。
 */
async function reviewWithFallback({ keyword, content, titles = [], userContent = '', research = '' }, { env = process.env } = {}) {
  if (!env.DEEPSEEK_API_KEY && !env.MINIMAX_API_KEY) return null
  const parsed = parseTitleCandidates(content)
  const body = parsed.content
  const candidates = [...new Set([firstH1Title(body), ...titles, ...parsed.titles].filter(Boolean))].slice(0, 4)
  const sourceMaterial = [userContent, research && `Web research snippets:\n${research}`].filter(Boolean).join('\n\n').slice(0, 6000)
  const prompt = `You are a strict editor reviewing an SEO article before publication.

Target keyword: ${keyword}
Candidate titles (pick the one that would earn the most clicks from someone searching that keyword):
${candidates.map((title, index) => `${index + 1}) ${title}`).join('\n') || '(only the H1 in the article)'}

Source material and web research supplied to the writer (may be empty):
${sourceMaterial || '(none)'}

Article:
${body.slice(0, STATE_MAX)}

Return STRICT JSON only, no markdown fences, no commentary:
{
  "title_index": <integer, 1-based index of the best candidate title, or 0 if none is listed>,
  "invented_risk": <0-1, how likely the article states specific numbers, prices, benchmarks, dates or quotes that the source material does not support>,
  "topic_fit": <0-1, how clearly the article is substantively about AI, AI models/tools, AI software development, or the AI industry; use 0 for unrelated topics such as wrestling or medicine even when a name coincides with an AI product>,
  "intent_satisfaction": <0-1, how completely the title and body satisfy the target search intent and reader task>,
  "original_value": <0-2, 0 = generic unsourced overview, 1 = useful sourced synthesis, 2 = distinctive actionable analysis>,
  "offer": "<one of: cloud-gpu (GPU/hosting), ai-tool-referral (a specific AI tool the reader would try), ai-book (beginner AI book), llm-book (deep learning / LLM book), prompt-book (prompt engineering book), none>",
  "commercial_intent": <0-1, 0 = just wants to understand, 0.5 = comparing options, 1 = ready to buy or sign up>
}`
  const result = await callFallback(prompt, 1200)
  const text = result?.text
  if (!text) return null
  try {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start === -1 || end === -1) return null
    const json = JSON.parse(text.slice(start, end + 1))
    const review = {}
    const index = Number(json.title_index) - 1
    if (Number.isInteger(index) && candidates[index]) review.title = candidates[index]
    if (json.invented_risk !== undefined) review.inventedRisk = clamp01(json.invented_risk)
    if (json.topic_fit !== undefined) review.topicFit = clamp01(json.topic_fit)
    if (json.intent_satisfaction !== undefined) review.intentSatisfaction = clamp01(json.intent_satisfaction)
    if (json.original_value !== undefined) review.originalValue = Math.min(Math.max(Number(json.original_value) || 0, 0), 2)
    if (OFFER_KEYS.includes(json.offer) && json.offer !== 'none') review.offer = json.offer
    if (json.commercial_intent !== undefined) review.commercialIntent = clamp01(json.commercial_intent)
    return Object.keys(review).length ? { model: result.statKey, ...review } : null
  } catch (error) {
    console.warn('[Review] DeepSeek 评审解析失败(忽略):', error?.message)
    return null
  }
}

export async function reviewArticle(input, options = {}) {
  const result = await reviewWithDecisions(input, options)
  if (!result.skipped) return result
  const fallback = await reviewWithFallback(input, options)
  return fallback || result
}

export function applyReview(content, review) {
  let result = String(content || '').replace(/<!--\s*offer:[^>]*-->/g, '')
  if (review?.title && H1_RE.test(result)) result = result.replace(H1_RE, () => `# ${review.title}`)
  if (review?.offer && OFFER_KEYS.includes(review.offer) && review.offer !== 'none') {
    result = `${result.trim()}\n\n<!-- offer: ${review.offer} -->\n`
  }
  return result
}

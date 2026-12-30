/**
 * SEO 引擎自检：node scripts/seo-selfcheck.js
 * 不联网、不碰 DB：验证时间预算 / 标题兜底 / 模型质量 / 多 Key / API 持久化 / 免费 API 解析 / 实时检索 / 搜索型选题 / 语义去重 / 证据包 / 旧文刷新 / 工具官方证据 / 每日配比 / 返佣守卫 / 文章配图 / 决策评审 / 每日决策题。
 */
import assert from 'node:assert'

// 即使终端已导出云服务变量，自检也不能访问真实存储。
const storageEnvNames = [
  'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
  'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN',
]
const originalStorageEnv = Object.fromEntries(storageEnvNames.map(name => [name, process.env[name]]))
for (const name of storageEnvNames) delete process.env[name]

// 1) 时间预算：估算取平均但有下限；已用+估算+收尾余量 不超上限才开新篇
const { estimateArticleMs, canStartAnother, MIN_ESTIMATE_MS, DEFAULT_ESTIMATE_MS } =
  await import('../src/lib/seo/budget.js')
assert.equal(estimateArticleMs([]), DEFAULT_ESTIMATE_MS)
assert.equal(estimateArticleMs(null), DEFAULT_ESTIMATE_MS)
assert.equal(estimateArticleMs([10_000, 20_000]), MIN_ESTIMATE_MS) // 平均低于下限 → 取下限
assert.equal(estimateArticleMs([120_000, 180_000]), 150_000)
assert.ok(canStartAnother({ elapsedMs: 0, durations: [], maxDurationMs: 300_000 }))
assert.ok(!canStartAnother({ elapsedMs: 200_000, durations: [120_000], maxDurationMs: 300_000 }))
// 边界：恰好压线允许，超 1ms 拒绝
assert.ok(canStartAnother({ elapsedMs: 180_000, durations: [90_000], maxDurationMs: 300_000 }))
assert.ok(!canStartAnother({ elapsedMs: 180_001, durations: [90_000], maxDurationMs: 300_000 }))

// 2) 标题兜底链：DB title → 正文 H1 → 关键词兜底，任何情况不出裸关键词
const { cleanTitle, firstH1, resolveArticleTitle, ensureLeadingH1, keywordTitle } =
  await import('../src/lib/articleTitle.js')
assert.equal(cleanTitle('  <b>"Hello World."</b>  '), 'Hello World')
assert.equal(firstH1('# Real Title\n\nbody'), 'Real Title')
assert.equal(firstH1('<h1 class="x">Html Title</h1>'), 'Html Title')
assert.equal(firstH1('no heading'), '')
const kw = 'best free ai tools'
assert.equal(resolveArticleTitle({ title: 'DB Title', keyword: kw, content: '# H1 Title' }), 'DB Title')
assert.equal(resolveArticleTitle({ title: kw, keyword: kw, content: '# H1 Title' }), 'H1 Title')
assert.equal(resolveArticleTitle({ keyword: kw }), keywordTitle(kw))
assert.ok(resolveArticleTitle({ keyword: kw }).endsWith('— A Plain-English Guide'))
assert.equal(resolveArticleTitle({}), 'AI Guide')
// ensureLeadingH1：缺 H1 补 / 裸关键词 H1 换 / 规范 H1 保留 / HTML 转义
assert.equal(ensureLeadingH1('body only', 'T', kw), '# T\n\nbody only')
assert.equal(ensureLeadingH1(`# ${kw}\n\nbody`, 'Real T', kw), '# Real T\n\nbody')
assert.equal(ensureLeadingH1('# Good\n\nbody', 'Other', kw), '# Good\n\nbody')
assert.equal(ensureLeadingH1(`<h1>${kw}</h1>x`, 'A & B', kw), '<h1>A &amp; B</h1>x')

// 2b) 正文 XSS：提示词里混着公开新闻标题/摘要，可能被注入原始 HTML，渲染前必须清掉
const { renderArticleHtml } = await import('../src/lib/article.js')
const evilHtml = renderArticleHtml('# T\n\n<img src=x onerror=alert(1)>\n\n<a href=javascript:alert(2)>x</a>\n\n<svg onload=alert(3)></svg>\n\n<script>alert(4)</script>')
assert.ok(!/onerror|onload|javascript:|<script/i.test(evilHtml))
assert.ok(!renderArticleHtml('<style>body{color:red}</style>').includes('<style'))
// 正常配图与外链不受影响
const goodHtml = renderArticleHtml('# T\n\n![a](https://cdn.example.com/a.jpg)\n\n[x](https://example.com)')
assert.ok(goodHtml.includes('src="https://cdn.example.com/a.jpg"'))
assert.ok(goodHtml.includes('href="https://example.com"'))

// 3) 模型与账号：质量/实测表现排序；Key 去重；仅账号限制触发换 Key
const { orderModels, scoreArticleQuality, getOpenRouterApiKeys, shouldSwitchAccount, generateSEOArticle, getAccountRunStats, buildMetaDescription, isUsableFreeModel, getModelTiming, getModelRunStats, resetRunState, untriedFirst, isTruncatedArticle, rejectArticleReason, getMinPublishWords } =
  await import('../src/lib/seo/generator.js')
// 同一次运行里刚失败过的模型不再重复试；全失败过时退回完整列表
assert.deepEqual(untriedFirst(['a', 'b'], { a: 1 }), ['b'])
assert.deepEqual(untriedFirst(['a', 'b'], {}), ['a', 'b'])
assert.deepEqual(untriedFirst(['a'], { a: 2 }), ['a'])
// 免费池里必须带 tools 数组才能回答的 toolcall 类、非文本类都不能进候选
assert.equal(isUsableFreeModel('z-ai/glm-5.3:free'), true)
assert.equal(isUsableFreeModel('scaledown/toolcall:free'), false)
assert.equal(isUsableFreeModel('scaledown/toolcall-fast:free'), false)
assert.equal(isUsableFreeModel('google/gemma-4-31b-it:free'), true)
assert.equal(isUsableFreeModel('openai/gpt-image-1:free'), false)
const available = ['plain/model', 'qwen/qwen-72b']
const empty = { ok: {}, fail: {}, short: {} }
assert.deepEqual(orderModels(available, empty), ['qwen/qwen-72b', 'plain/model'])
assert.equal(orderModels(available, { ok: { 'plain/model': 1 }, fail: {}, short: {} })[0], 'plain/model')
assert.deepEqual(orderModels(available, { ok: {}, fail: { 'qwen/qwen-72b': 1 }, short: {} }), ['plain/model', 'qwen/qwen-72b'])
const qualityStats = {
  ok: { 'plain/model': 1, 'qwen/qwen-72b': 1 }, fail: {}, short: {},
  quality: { 'plain/model': 4, 'qwen/qwen-72b': 1 },
}
assert.equal(orderModels(available, qualityStats)[0], 'plain/model')
const qualityArticle = `# Good Title\n\n## One\n${Array(600).fill('word').join(' ')}\n\n## Two\n\n## Three`
assert.equal(scoreArticleQuality(qualityArticle), 4)
assert.equal(scoreArticleQuality('short'), 0)
// 截断与碎片：写了一半的输出绝不发布（12/21-12/22 有 4/14 篇断在半句上）
const completeArticle = `# Good Title\n\nIntro sentence.\n\n## 1. One\n\n${'word '.repeat(520)}\n\n<!-- titles: Good Title | Alt One | Alt Two -->`
assert.equal(isTruncatedArticle(completeArticle), false)
assert.equal(isTruncatedArticle('# T\n\nIntro paragraph that stops mid sentence'), true)
assert.equal(isTruncatedArticle('# T\n\nIntro.\n\n![Two laptops side by side on a desk at sunset](gen:1'), true)
assert.equal(isTruncatedArticle('# T\n\n![A](gen:1\n\n后面的完整句子在这里。'), true) // 正文中间的断图也不能放过
assert.equal(isTruncatedArticle('# T\n\n![A desk](gen:1)\n\nA full final sentence.'), false) // 闭合的 gen 占位符是正常图位
assert.equal(isTruncatedArticle('# T\n\n![broken](gen:1\n\n<!-- titles: T | B | C -->'), true) // 有 titles 行但图没闭合仍拦截
assert.equal(isTruncatedArticle('# T\n\nIntro.\n\n## Last\n\nA full final sentence.'), false)
assert.equal(isTruncatedArticle('# T\n\nBody.\n\n| a | b |\n| - | - |\n| 1 | 2 |'), false)
assert.equal(isTruncatedArticle('# T\n\nBody.\n\n**Key takeaways**'), false)
assert.equal(isTruncatedArticle('# T\n\nBody.\n\nSources: https://example.com/a, https://example.com/b'), false)
assert.equal(isTruncatedArticle(''), true)
assert.equal(getMinPublishWords({}), 450)
assert.equal(getMinPublishWords({ SEO_MIN_PUBLISH_WORDS: '380' }), 380)
assert.equal(getMinPublishWords({ SEO_MIN_PUBLISH_WORDS: 'abc' }), 450)
assert.equal(rejectArticleReason(completeArticle), null)
assert.match(rejectArticleReason(`${'word '.repeat(120).trim()}.`), /^too short \(120 words\)/)
assert.match(rejectArticleReason('# T\n\nIntro that stops mid sentence'), /^truncated/)
assert.match(rejectArticleReason(`${'word '.repeat(500)} 这是一段中文正文段落用来测试非英文内容拦截。`), /non-English/)
assert.match(rejectArticleReason(`${'word '.repeat(500)} According to the report [1] the model is fast.`), /unlinked numeric citation/)
// meta description：不在半个词/半个句子上硬切；首段缺失用英文兜底
assert.equal(buildMetaDescription('Short intro that fits.', 'kw'), 'Short intro that fits.')
assert.equal(buildMetaDescription('', 'best free ai tools'), 'best free ai tools — a plain-English guide')
const longIntro = 'Learning how to use Claude AI takes minutes, but mastering its nuances unlocks a powerful thinking partner for work and creativity. The second sentence keeps going well past the limit so it has to be cut somewhere sensible.'
const sentenceCut = buildMetaDescription(longIntro, 'kw')
assert.ok(sentenceCut.length <= 156)
assert.ok(sentenceCut.endsWith('.')) // 在句末收尾
assert.ok(!sentenceCut.includes('second sentence'))
const wordCut = buildMetaDescription('word '.repeat(60).trim(), 'kw')
assert.ok(wordCut.length <= 156)
assert.ok(wordCut.endsWith('…')) // 没有句末可收时退到词边界
assert.ok(!wordCut.includes('word word word word word word word word word word word word word word word word word word word word word word word word word word word word word word word word'))
assert.deepEqual(getOpenRouterApiKeys({
  OPENROUTER_API_KEY: ' primary ',
  OPENROUTER_API_KEYS: 'second,primary\nthird',
}), ['primary', 'second', 'third'])
assert.equal(shouldSwitchAccount({ status: 401 }), true)
assert.equal(shouldSwitchAccount({ status: 402 }), true)
assert.equal(shouldSwitchAccount({ status: 403, error: { metadata: { limit_source: 'openrouter_key_limit' } } }), true)
assert.equal(shouldSwitchAccount({ status: 403 }), false)
assert.equal(shouldSwitchAccount({ status: 429, headers: new Headers({ 'X-RateLimit-Limit': '50' }) }), true)
assert.equal(shouldSwitchAccount({ status: 429 }), false)
assert.equal(shouldSwitchAccount({ status: 500 }), false)
process.env.OPENROUTER_MODEL = 'plain/model'
assert.equal(orderModels(available, empty)[0], 'plain/model')
delete process.env.OPENROUTER_MODEL

// 4) API 持久化：历史评分聚合、脱敏日志、Redis 缓存、账号 TTL 冷却与故障降级
const {
  getAccountCooldownSeconds, getAccountCooldowns, loadModelStats, recordApiCall,
  sanitizeApiError, setAccountCooldown,
} = await import('../src/lib/seo/telemetry.js')
const redisData = new Map()
const fakeRedis = {
  async get(key) { return redisData.get(key) ?? null },
  async set(key, value, options) { redisData.set(key, { value, options }) },
}
// 模拟 Upstash 自动反序列化字符串；保留冷却时间的原始字符串。
const redisClient = {
  async get(key) {
    const item = await fakeRedis.get(key)
    if (!item) return null
    return key.startsWith('seo:model:stats') ? JSON.parse(item.value) : item.value
  },
  async set(key, value, options) { await fakeRedis.set(key, value, options) },
}
const historyRows = [
  { model: 'plain/model', outcome: 'success', quality_score: 4 },
  { model: 'plain/model', outcome: 'short', quality_score: 0 },
  { model: 'qwen/qwen-72b', outcome: 'error', quality_score: 0 },
]
const insertedLogs = []
const fakeAdmin = {
  from(table) {
    assert.equal(table, 'api_call_logs')
    return {
      select() { return this },
      eq(field, value) { assert.equal(field, 'provider'); assert.equal(value, 'openrouter'); return this },
      gte(field, value) { assert.equal(field, 'created_at'); assert.ok(!Number.isNaN(Date.parse(value))); return this },
      order() { return this },
      async limit(count) { return { data: historyRows.slice(0, count), error: null } },
      async insert(row) { insertedLogs.push(row); return { error: null } },
    }
  },
}
const now = new Date('2026-12-16T08:00:00.000Z')
const historicalStats = await loadModelStats({ redisClient, adminClient: fakeAdmin, now })
assert.equal(historicalStats.ok['plain/model'], 1)
assert.equal(historicalStats.quality['plain/model'], 4)
assert.equal(historicalStats.short['plain/model'], 1)
assert.equal(historicalStats.fail['qwen/qwen-72b'], 1)
assert.equal(orderModels(available, historicalStats)[0], 'plain/model')
assert.equal(redisData.get('seo:model:stats').options.ex, 7 * 86400)
await recordApiCall({
  accountSlot: 'account-1', model: 'plain/model', outcome: 'error', httpStatus: 402,
  error: 'Bearer sk-or-v1-testsecretvalue', latencyMs: 1234,
}, { redisClient, adminClient: fakeAdmin })
assert.equal(insertedLogs.length, 1)
assert.equal(insertedLogs[0].http_status, 402)
assert.equal(insertedLogs[0].latency_ms, 1234)
assert.ok(!insertedLogs[0].error.includes('testsecretvalue'))
assert.ok(!sanitizeApiError('sk-or-v1-testsecretvalue').includes('testsecretvalue'))
assert.equal((await loadModelStats({ redisClient, adminClient: fakeAdmin, now })).fail['plain/model'], 1)
assert.equal(getAccountCooldownSeconds({ status: 402 }), 86400)
assert.equal(getAccountCooldownSeconds({ status: 429, headers: new Headers({ 'Retry-After': '120' }) }), 120)
assert.equal(getAccountCooldownSeconds({ status: 500 }), 0)
await setAccountCooldown('account-1', { status: 402 }, { redisClient, now: now.getTime() })
const cooledDown = await getAccountCooldowns(['account-1', 'account-2'], { redisClient, now: now.getTime() })
assert.ok(cooledDown.has('account-1'))
assert.ok(!cooledDown.has('account-2'))
assert.equal((await getAccountCooldowns(['account-1'], {
  redisClient, now: now.getTime() + 86401_000,
})).size, 0)
const originalWarn = console.warn
console.warn = () => {}
try {
  const degraded = await loadModelStats({
    redisClient: { async get() { throw new Error('Redis unavailable') } }, adminClient: null,
  })
  assert.deepEqual(degraded, { ok: {}, fail: {}, short: {}, quality: {} })
  await recordApiCall({ model: 'plain/model', outcome: 'success' }, {
    redisClient: null,
    adminClient: { from() { return { async insert() { return { error: new Error('Supabase unavailable') } } } } },
  })
} finally {
  console.warn = originalWarn
}

// 5) AI 新闻筛选：中文产品发布不能漏掉，普通公司/财经新闻不能混入
const { isRelevantTopic } = await import('../src/lib/seo/trends.js')
assert.equal(isRelevantTopic('阿里发布世界模型HappyOyster1.5'), true)
assert.equal(isRelevantTopic('字节Seed3D 3.0上线：AI 3D生成再提速'), true)
assert.equal(isRelevantTopic('Alibaba unveils a new world model'), true)
assert.equal(isRelevantTopic('斥资6亿元 阿里在杭州拿下5幅地'), false)
assert.equal(isRelevantTopic('Global stock markets close higher'), false)
assert.equal(isRelevantTopic('Sora Ayame needs surgery after a wrestling injury'), false)
assert.equal(isRelevantTopic('Sora Ayame fractured eye socket Monthly Puroresu'), false)
assert.equal(isRelevantTopic('OpenAI Sora adds a new video generation model'), true)
assert.equal(isRelevantTopic('Sora text-to-video model gets an update'), true)
assert.equal(isRelevantTopic('Cursor code editor adds an AI coding assistant'), true)

// 6) 免费内容 API：解析 HN / arXiv / GDELT / GitHub，过滤非法研究链接
const { parseArxivFeed, normalizeHackerNews, normalizeGdelt, parseGdeltDate } =
  await import('../src/lib/seo/sources.js')
const papers = parseArxivFeed(`<feed><entry><title>A &amp; B</title><id>http://arxiv.org/abs/1234.5678</id><published>2026-12-15T00:00:00Z</published><summary>A &lt; B &amp; C</summary></entry></feed>`)
assert.equal(papers.length, 1)
assert.equal(papers[0].title, 'A & B')
assert.equal(papers[0].url, 'https://arxiv.org/abs/1234.5678')
assert.equal(papers[0].summary, 'A < B & C')
assert.equal(papers[0].relevant, true)
const hn = normalizeHackerNews({ hits: [{ title: 'OpenAI releases a model', objectID: '42', points: 100, num_comments: 20, created_at: '2026-12-16T00:00:00.000Z' }] })
assert.equal(hn[0].url, 'https://news.ycombinator.com/item?id=42')
assert.equal(hn[0].heat, '100 points · 20 comments')
const gdelt = normalizeGdelt({ articles: [{ title: 'AI news', domain: 'example.com', url: 'https://example.com/news', seendate: '20261216T071500Z' }] })
assert.equal(gdelt[0].publishedAt, Date.UTC(2026, 11, 16, 7, 15, 0))
assert.equal(parseGdeltDate('invalid'), null)
const { formatResearchResults } = await import('../src/lib/seo/research.js')
const research = formatResearchResults([
  { title: 'Report', url: 'https://example.com/report', content: 'Useful snippet' },
  { title: 'Unsafe', url: 'javascript:alert(1)', content: 'discard' },
])
assert.ok(research.includes('https://example.com/report'))
assert.ok(research.includes('Useful snippet'))
assert.ok(!research.includes('javascript:'))
const { mapGithubRepository, buildGithubRanking } = await import('../src/lib/github.js')
const repos = [mapGithubRepository({
  full_name: 'acme/agent', html_url: 'https://github.com/acme/agent', description: 'AI agent',
  stargazers_count: 12345, language: 'TypeScript', created_at: '2026-12-01T00:00:00Z',
})]
const ranking = buildGithubRanking(repos, new Date('2026-12-16T00:00:00Z'))
assert.equal(repos[0].owner, 'acme')
assert.equal(ranking.top3[0].repo, 'agent')
assert.equal(ranking.top3[0].stars, '12.3K')
assert.equal(ranking.top3[0].weeklyGrowth, null)
assert.ok(ranking.period.includes('Nov 16, 2026'))

// 7) 返佣守卫：未启用/空链接/不存在 → null（不渲染空按钮）；工具覆盖表换链
const { OFFERS, getOffer, toolUrl, TOOL_AFFILIATE } = await import('../src/lib/offers.js')
assert.equal(getOffer('cloud-gpu'), null)
assert.equal(getOffer('no-such-id'), null)
assert.ok(getOffer('ai-book').url.includes('amazon.com/s'))
OFFERS['cloud-gpu'].enabled = true // enabled 但 url 仍为空 → 依然不渲染
try { assert.equal(getOffer('cloud-gpu'), null) } finally { OFFERS['cloud-gpu'].enabled = false }
assert.equal(toolUrl('Runway', 'https://runwayml.com'), 'https://runwayml.com')
TOOL_AFFILIATE['Runway'] = 'https://runwayml.com/?via=test'
try { assert.equal(toolUrl('Runway', 'https://runwayml.com'), 'https://runwayml.com/?via=test') }
finally { delete TOOL_AFFILIATE['Runway'] }

// 7b) 工具证据刷新：官方域名、HTML 清洗、原文摘录校验、字段合并与持久数据合法性
const {
  htmlToText, isOfficialUrl, buildToolEvidencePrompt, validateToolClaims, buildVerifiedToolUpdate, collectOfficialSources,
} = await import('../src/lib/seo/toolRefresh.js')
const { TOOL_VERIFICATION } = await import('../src/lib/toolVerification.js')
const { TOOLS: VERIFIED_TOOLS, applyToolVerification } = await import('../src/lib/toolsData.js')
const chatgptTool = VERIFIED_TOOLS.find(tool => tool.slug === 'chatgpt')
assert.equal(isOfficialUrl('https://openai.com/chatgpt/pricing', chatgptTool), true)
assert.equal(isOfficialUrl('https://openai.com.evil.example/pricing', chatgptTool), false)
assert.equal(htmlToText('<style>x</style><p>Plus costs <b>$20</b>.</p><script>bad()</script>'), 'Plus costs $20 .')
const officialText = 'ChatGPT Plus is available for $20 per month. The Free plan includes limited access to messages and tools.'
const officialSources = [{ url: 'https://openai.com/pricing', text: officialText }]
const validClaimsJson = JSON.stringify({ claims: [
  { field: 'pricingSummary', value: 'Free plan with limited access; Plus is $20/month.', source_url: 'https://openai.com/pricing', evidence: 'ChatGPT Plus is available for $20 per month.' },
  { field: 'feature', value: 'Free plan includes limited messages and tools', source_url: 'https://openai.com/pricing', evidence: 'The Free plan includes limited access to messages and tools.' },
  { field: 'feature', value: 'Second verified feature', source_url: 'https://openai.com/pricing', evidence: 'The Free plan includes limited access to messages and tools.' },
  { field: 'pricingModel', value: 'Freemium', source_url: 'https://openai.com/pricing', evidence: 'This excerpt is not present in the official source.' },
  { field: 'hasFreeTier', value: 'yes', source_url: 'https://openai.com/pricing', evidence: 'The Free plan includes limited access to messages and tools.' },
] })
const checkedClaims = validateToolClaims(validClaimsJson, chatgptTool, officialSources)
assert.equal(checkedClaims.valid.length, 3)
assert.equal(checkedClaims.rejected, 2)
const verifiedUpdate = buildVerifiedToolUpdate(chatgptTool, checkedClaims.valid, { now: new Date('2026-12-30T00:00:00Z') })
assert.equal(verifiedUpdate.lastVerified, '2026-12-30')
assert.equal(verifiedUpdate.changes.pricingSummary, 'Free plan with limited access; Plus is $20/month.')
assert.equal(verifiedUpdate.changes.features.length, 2)
assert.ok(buildToolEvidencePrompt(chatgptTool, officialSources).includes('copied verbatim'))
const geminiTool = VERIFIED_TOOLS.find(tool => tool.slug === 'gemini')
const consumerPlanText = 'Google AI Pro includes Gemini app access with higher limits and premium features. '.repeat(3)
const geminiSources = await collectOfficialSources(geminiTool, {
  limit: 2,
  search: async () => [
    { url: 'https://aistudio.google.com/docs/pricing', title: 'Gemini API pricing', content: 'API pricing content. '.repeat(20) },
    { url: 'https://one.google.com/explore-plan', title: 'Google AI Pro plans', content: consumerPlanText },
  ],
  fetchImpl: async () => ({ ok: false }),
})
assert.ok(geminiSources.some(source => source.url === 'https://one.google.com/explore-plan'))
assert.ok(!geminiSources.some(source => source.url.includes('aistudio.google.com')))
TOOL_VERIFICATION.chatgpt = verifiedUpdate
try {
  const merged = applyToolVerification({ ...chatgptTool, pricingSummary: 'old' })
  assert.equal(merged.pricingSummary, verifiedUpdate.changes.pricingSummary)
  assert.equal(merged.lastVerified, '2026-12-30')
  assert.equal(merged.verificationSources.length, 1)
} finally {
  delete TOOL_VERIFICATION.chatgpt
}
for (const [slug, verification] of Object.entries(TOOL_VERIFICATION)) {
  const tool = VERIFIED_TOOLS.find(item => item.slug === slug)
  assert.ok(tool, `Unknown verified tool slug: ${slug}`)
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(verification.lastVerified), slug)
  assert.ok(verification.verificationSources.length > 0, slug)
  for (const source of verification.verificationSources) assert.ok(isOfficialUrl(source.url, tool), `${slug}: ${source.url}`)
}

// 8) 检索 + 多 Key 端到端（mock fetch）：Tavily 资料进入提示词，主 Key 402 后换 Key 成功
const originalFetch = globalThis.fetch
const originalPrimaryKey = process.env.OPENROUTER_API_KEY
const originalExtraKeys = process.env.OPENROUTER_API_KEYS
const originalTavilyKey = process.env.TAVILY_API_KEY
const originalDeepSeekKey = process.env.DEEPSEEK_API_KEY
const originalMinimaxKey = process.env.MINIMAX_API_KEY
const completionKeys = []
const deepseekKeys = []
const minimaxKeys = []
let failOpenRouter = false
let truncatedOpenRouter = false
let lengthOpenRouter = false
let deepseekEmptyOnce = false
let deepseekEmptyLengthOnce = false
let failMinimax = false
let evidenceCalls = 0
const fallbackBodies = []
const truncatedArticle = '# T\n\nIntro paragraph that stops mid sentence'
const mockEvidenceResponse = JSON.stringify({
  search_intent: 'Compare current ChatGPT plans',
  claims: [{ fact: 'Sourced research detail', source_url: 'https://example.com/report', evidence: 'Tavily research snippet' }],
  unknowns: [], must_answer: ['What is included?'], internal_links: ['/tools/chatgpt'],
})
const tavilyQueries = []
let completionPrompt = ''
process.env.OPENROUTER_API_KEY = 'test-primary'
process.env.OPENROUTER_API_KEYS = 'test-secondary'
process.env.TAVILY_API_KEY = 'test-tavily'
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  if (url === 'https://api.tavily.com/search') {
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-tavily')
    const body = JSON.parse(init.body)
    assert.equal(body.search_depth, 'basic')
    assert.equal(body.auto_parameters, false)
    tavilyQueries.push(body.query)
    return Response.json({ results: [{ title: 'Live research', url: 'https://example.com/report', content: 'Tavily research snippet' }] })
  }
  if (url === 'https://openrouter.ai/api/v1/models') {
    return Response.json({ data: [{ id: 'qwen/qwen-72b', pricing: { prompt: '0', completion: '0' } }] })
  }
  if (url === 'https://openrouter.ai/api/v1/chat/completions') {
    const key = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '')
    completionKeys.push(key)
    completionPrompt = JSON.parse(init.body).messages[0].content
    if (completionPrompt.includes('You are the research editor for an AI tools article')) {
      evidenceCalls++
      return Response.json({
        id: 'chatcmpl-evidence', object: 'chat.completion', created: 0, model: 'qwen/qwen-72b',
        choices: [{ index: 0, message: { role: 'assistant', content: mockEvidenceResponse }, finish_reason: 'stop' }],
      })
    }
    if (lengthOpenRouter) {
      return Response.json({
        id: 'chatcmpl-length', object: 'chat.completion', created: 0, model: 'qwen/qwen-72b',
        choices: [{ index: 0, message: { role: 'assistant', content: qualityArticle }, finish_reason: 'length' }],
      })
    }
    if (truncatedOpenRouter) {
      // 模拟模型写到一半就断（半句结尾、无 titles 行）
      return Response.json({
        id: 'chatcmpl-truncated', object: 'chat.completion', created: 0, model: 'qwen/qwen-72b',
        choices: [{ index: 0, message: { role: 'assistant', content: truncatedArticle }, finish_reason: 'stop' }],
      })
    }
    if (failOpenRouter) {
      return Response.json({ error: { code: 429, message: 'Provider returned error' } }, { status: 429 })
    }
    if (key === 'test-primary') {
      return Response.json({ error: { code: 402, message: 'Insufficient credits' } }, { status: 402 })
    }
    return Response.json({
      id: 'chatcmpl-test', object: 'chat.completion', created: 0, model: 'qwen/qwen-72b',
      choices: [{ index: 0, message: { role: 'assistant', content: qualityArticle }, finish_reason: 'stop' }],
    })
  }
  if (url === 'https://api.deepseek.com/chat/completions') {
    deepseekKeys.push(new Headers(init?.headers).get('authorization')?.replace('Bearer ', ''))
    const requestBody = JSON.parse(init.body)
    fallbackBodies.push(requestBody)
    const promptText = requestBody.messages[0].content
    let content = qualityArticle
    let finishReason = 'stop'
    if (deepseekEmptyOnce) {
      deepseekEmptyOnce = false
      content = '' // 模拟推理型模型偶发的空返回
    } else if (deepseekEmptyLengthOnce) {
      deepseekEmptyLengthOnce = false
      content = ''
      finishReason = 'length' // 模拟思考烧光 max_tokens 后的空返回
    } else if (promptText.includes('social media copywriter')) {
      content = JSON.stringify({
        x: 'DeepSeek X post https://www.zkwatcher.top/article/x',
        redditTitle: 'DeepSeek reddit title',
        redditBody: 'DeepSeek reddit body https://www.zkwatcher.top/article/x',
        hnTitle: 'DeepSeek HN title',
      })
    } else if (promptText.includes('invented_risk')) {
      content = JSON.stringify({ title_index: 2, invented_risk: 0.2, topic_fit: 0.95, intent_satisfaction: 0.9, original_value: 1.5, offer: 'ai-tool-referral', commercial_intent: 0.6 })
    }
    return Response.json({
      id: 'chatcmpl-deepseek', object: 'chat.completion', created: 0, model: 'deepseek-flash',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finishReason }],
    })
  }
  if (url === 'https://api.minimax.io/v1/chat/completions') {
    minimaxKeys.push(new Headers(init?.headers).get('authorization')?.replace('Bearer ', ''))
    fallbackBodies.push(JSON.parse(init.body))
    if (failMinimax) {
      return Response.json({ error: { code: 429, message: 'MiniMax unavailable' } }, { status: 429 })
    }
    return Response.json({
      id: 'chatcmpl-minimax', object: 'chat.completion', created: 0, model: 'DeepSeek-Flash',
      choices: [{ index: 0, message: { role: 'assistant', content: qualityArticle }, finish_reason: 'stop' }],
    })
  }
  throw new Error(`unexpected fetch: ${url}`)
}
try {
  assert.equal(await generateSEOArticle('quality test'), qualityArticle)
  assert.deepEqual(completionKeys, ['test-primary', 'test-secondary'])
  assert.ok(completionPrompt.includes('Current web research'))
  assert.ok(completionPrompt.includes('Tavily research snippet'))
  const accounts = getAccountRunStats()
  assert.equal(accounts.limited['account-1'], 402)
  assert.equal(accounts.ok['account-2'], 1)

  // 搜索型选题：意图检索走 targetQuery，提示词点明「读者搜的是什么」
  assert.deepEqual(tavilyQueries, ['quality test'])
  assert.equal(await generateSEOArticle('OpenAI launches GPT-5.2 with a new reasoning mode', '', { targetQuery: 'GPT-5.2' }), qualityArticle)
  assert.deepEqual(tavilyQueries, ['quality test', 'OpenAI launches GPT-5.2 with a new reasoning mode', 'GPT-5.2'])
  assert.ok(completionPrompt.includes('Target search query'))
  assert.ok(completionPrompt.includes('GPT-5.2'))
  // 没有搜索型短语、关键词又是整句英文标题：只当话题，不要求整句重复 5-8 次
  assert.equal(await generateSEOArticle('Google launches a brand new AI model that writes code better than humans'), qualityArticle)
  assert.ok(completionPrompt.includes('never a phrase to repeat verbatim'))
  assert.ok(!completionPrompt.includes('naturally 5-8 times'))
  assert.ok(!completionPrompt.includes('5-8 times')) // 全提示词不得有关键词堆砌密度要求
  assert.ok(completionPrompt.includes('Factual grounding and citations'))
  assert.ok(completionPrompt.includes('Never write bare numeric citations'))
  // 配图：提示词只教占位符，不再让模型编造真实图片 URL
  assert.ok(completionPrompt.includes('(gen:1)'))
  assert.ok(completionPrompt.includes(`use ${new Date().getUTCFullYear()}`))
  assert.ok(completionPrompt.includes('<!-- titles: First | Second | Third -->'))
  assert.ok(!completionPrompt.includes('Unsplash'))
  // 时间去向计时：3 次生成 = 第 1 次主 Key 402 换 Key（2 次尝试）+ 后两次各 1 次，摘要里不能是 0
  const timing = getModelTiming()
  assert.equal(timing.attempts, 4)
  assert.ok(timing.modelMs >= 0 && timing.researchMs >= 0)
  // 每次请求都要清零：热实例复用模块状态，否则下一次 cron 的摘要会带上这次的统计
  resetRunState()
  assert.equal(getModelTiming().attempts, 0)
  assert.deepEqual(getModelRunStats().ok, {})
  assert.deepEqual(getModelRunStats().truncated, {})
  assert.deepEqual(getAccountRunStats().limited, {})

  // 证据优先与刷新/差异化提示词：先形成证据包，再写正文；旧文刷新携带明确改造任务
  const evidenceMeta = {}
  assert.equal(await generateSEOArticle('ChatGPT pricing', '', { evidenceFirst: true, meta: evidenceMeta }), qualityArticle)
  assert.equal(evidenceMeta.evidence.status, 'ready')
  assert.equal(evidenceMeta.evidence.claims.length, 1)
  assert.ok(completionPrompt.includes('Verified evidence pack'))
  assert.ok(completionPrompt.includes('must map to a claim'))
  await generateSEOArticle('ChatGPT pricing', '# Old ChatGPT pricing article', {
    refresh: true, intentAngle: 'Focus on regional taxes and annual billing', canonicalKeyword: 'ChatGPT review',
  })
  assert.ok(completionPrompt.includes('Refresh mode'))
  assert.ok(completionPrompt.includes('Differentiated search intent'))
  assert.ok(completionPrompt.includes('regional taxes and annual billing'))
  await generateSEOArticle('OpenAI launches GPT-5.2', 'Topic headline: OpenAI launches GPT-5.2\nTarget search query: GPT-5.2', { targetQuery: 'GPT-5.2' })
  assert.ok(completionPrompt.includes('Breaking trend format'))
  assert.ok(completionPrompt.includes('confirmed facts from unknowns'))

  // keyword 与 targetQuery 相同时只调一次 Tavily，节省搜索 credits
  const sameQueryBefore = tavilyQueries.length
  assert.equal(await generateSEOArticle('DeepSeek V4', '', { targetQuery: 'DeepSeek V4' }), qualityArticle)
  assert.deepEqual(tavilyQueries.slice(sameQueryBefore), ['DeepSeek V4'])

  // 截断/碎片端到端：模型只返回半截正文时宁可当天少一篇，也不发碎片（关键词留 pending，下一档 cron 重试）
  truncatedOpenRouter = true
  try {
    await assert.rejects(() => generateSEOArticle('truncated test'), error => error.code === 'thin-content')
    assert.equal(getModelRunStats().truncated['qwen/qwen-72b'], 1)
  } finally {
    truncatedOpenRouter = false
    resetRunState()
  }

  // 商业意图文章：vs 要对比表与明确推荐，pricing 要价格表且不许编价格，并检索官网一手信息
  const { commercialKind } = await import('../src/lib/seo/generator.js')
  assert.equal(commercialKind('DeepSeek vs ChatGPT'), 'vs')
  assert.equal(commercialKind('ChatGPT pricing'), 'pricing')
  assert.equal(commercialKind('best AI tools for coding'), 'list')
  assert.equal(commercialKind('how does ChatGPT work'), '')
  assert.equal(commercialKind('Perplexity Pro review'), 'review') // 单品评测走评测模板，不套 4-6 选项清单
  assert.equal(commercialKind('best AI tools for coding review'), 'list')
  await generateSEOArticle('Cursor review')
  assert.ok(completionPrompt.includes('who should use this product') && !completionPrompt.includes('Give 4-6 options'))
  await generateSEOArticle('DeepSeek vs ChatGPT')
  assert.ok(completionPrompt.includes('comparison table'))
  assert.ok(completionPrompt.includes('Never invent prices'))
  assert.ok(completionPrompt.includes('Official / reference sources'))
  await generateSEOArticle('ChatGPT pricing')
  assert.ok(completionPrompt.includes('official pricing page'))

  // DeepSeek 兜底：免费模型全 429 时才调用一次，用 DEEPSEEK_API_KEY，成功即返回正文
  process.env.DEEPSEEK_API_KEY = 'test-deepseek'
  failOpenRouter = true
  assert.equal(await generateSEOArticle('fallback test'), qualityArticle)
  assert.deepEqual(deepseekKeys, ['test-deepseek'])
  assert.equal(getModelRunStats().ok['deepseek/deepseek-flash'], 1)
  failOpenRouter = false

  // 免费模型截断（包括 finish_reason=length 但文本表面完整）必须进入付费兜底，不能发布或直接损失一篇
  truncatedOpenRouter = true
  assert.equal(await generateSEOArticle('truncated with paid fallback'), qualityArticle)
  truncatedOpenRouter = false
  lengthOpenRouter = true
  assert.equal(await generateSEOArticle('length flagged with paid fallback'), qualityArticle)
  lengthOpenRouter = false
  assert.ok(getModelRunStats().truncated['qwen/qwen-72b'] >= 2)
  assert.ok(getModelRunStats().ok['deepseek/deepseek-flash'] >= 3)

  // 社媒文案：免费模型全 429 时同样走 DeepSeek，不再退回模板
  const { generateSocialCopy } = await import('../src/lib/seo/generator.js')
  failOpenRouter = true
  const copy = await generateSocialCopy({ title: 'T', description: 'D', keyword: 'k', url: 'https://www.zkwatcher.top/article/x' })
  assert.equal(copy.hnTitle, 'DeepSeek HN title')
  assert.equal(copy.redditTitle, 'DeepSeek reddit title')
  failOpenRouter = false

  // 发布前评审：Decisions 免费额度耗尽（quota-reserve）时走 DeepSeek 兜底，不再整篇跳过
  const { reviewArticle } = await import('../src/lib/seo/review.js')
  const review = await reviewArticle(
    { keyword: 'best free ai tools', content: qualityArticle, titles: ['Alt One', 'Alt Two'] },
    {
      env: { OPENROUTER_API_KEY: 'test-key', DEEPSEEK_API_KEY: 'test-deepseek' },
      fetchImpl: async () => Response.json({ data: { free_model_daily_requests: { used: 50, limit: 50 } } }),
    },
  )
  assert.equal(review.skipped, undefined)
  // 候选 = [正文 H1 'Good Title', 'Alt One', 'Alt Two']，mock 返回 title_index=2
  assert.equal(review.title, 'Alt One')
  assert.equal(review.offer, 'ai-tool-referral')
  assert.equal(review.inventedRisk, 0.2)
  assert.equal(review.topicFit, 0.95)
  assert.equal(review.intentSatisfaction, 0.9)
  assert.equal(review.originalValue, 1.5)
  assert.equal(review.commercialIntent, 0.6)

  // DeepSeek 偶发空内容：整链重试一轮后拿到正文，而不是直接判失败
  deepseekEmptyOnce = true
  failOpenRouter = true
  const beforeRetry = deepseekKeys.length
  assert.equal(await generateSEOArticle('retry on empty'), qualityArticle)
  assert.equal(deepseekKeys.length, beforeRetry + 2) // 第一次空内容，第二次成功
  // 付费兜底必须显式关闭 thinking：否则 DeepSeek-Flash 默认 high 推理会烧光 max_tokens 只回空 content
  assert.ok(fallbackBodies.length > 0)
  for (const body of fallbackBodies) {
    assert.equal(body.thinking?.type, 'disabled')
    assert.equal(body.reasoning_effort, 'none')
  }
  assert.equal(fallbackBodies.at(-1).max_tokens, 6144)
  // finish_reason=length 的空返回单独标注原因并触发整链重试
  deepseekEmptyLengthOnce = true
  failOpenRouter = true
  resetRunState()
  assert.equal(await generateSEOArticle('retry on length-empty'), qualityArticle)
  assert.equal(getModelRunStats().fail['deepseek/deepseek-flash'], 1)
  assert.equal(getModelRunStats().err['deepseek/deepseek-flash'], 'empty content (finish_reason=length)')
  failOpenRouter = false

  // MiniMax 兜底优先于 DeepSeek：配了 MINIMAX_API_KEY 就先用 MiniMax 托管的 DeepSeek-Flash
  process.env.MINIMAX_API_KEY = 'test-minimax'
  failOpenRouter = true
  const deepseekCallsBefore = deepseekKeys.length
  assert.equal(await generateSEOArticle('minimax fallback'), qualityArticle)
  assert.deepEqual(minimaxKeys, ['test-minimax'])
  assert.equal(deepseekKeys.length, deepseekCallsBefore) // MiniMax 成功就不再调 DeepSeek
  assert.equal(getModelRunStats().ok['minimax/DeepSeek-Flash'], 1)

  failMinimax = true
  const minimaxCallsBeforeFailure = minimaxKeys.length
  const deepseekCallsBeforeFailover = deepseekKeys.length
  assert.equal(await generateSEOArticle('minimax unavailable failover'), qualityArticle)
  assert.equal(minimaxKeys.length, minimaxCallsBeforeFailure + 1)
  assert.equal(deepseekKeys.length, deepseekCallsBeforeFailover + 1) // MiniMax 不可用时才调用 DeepSeek
  failMinimax = false

  // 函数剩余时间不足时免费尝试预算为 0：不再调 OpenRouter，直接走付费兜底，避免被平台强杀
  const freeCallsBefore = completionKeys.length
  assert.equal(await generateSEOArticle('no time left', '', { remainingMs: 1000 }), qualityArticle)
  assert.equal(completionKeys.length, freeCallsBefore)
  const lowTimeMeta = {}
  const evidenceCallsBeforeLowTime = evidenceCalls
  assert.equal(await generateSEOArticle('no time for evidence', '', { remainingMs: 1000, evidenceFirst: true, meta: lowTimeMeta }), qualityArticle)
  assert.equal(evidenceCalls, evidenceCallsBeforeLowTime) // 时间不足时跳过辅助 Agent，直接写正文兜底
  assert.equal(lowTimeMeta.evidence.error, 'time-budget')
  failOpenRouter = false
} finally {
  globalThis.fetch = originalFetch
  if (originalPrimaryKey === undefined) delete process.env.OPENROUTER_API_KEY
  else process.env.OPENROUTER_API_KEY = originalPrimaryKey
  if (originalExtraKeys === undefined) delete process.env.OPENROUTER_API_KEYS
  else process.env.OPENROUTER_API_KEYS = originalExtraKeys
  if (originalTavilyKey === undefined) delete process.env.TAVILY_API_KEY
  else process.env.TAVILY_API_KEY = originalTavilyKey
  if (originalDeepSeekKey === undefined) delete process.env.DEEPSEEK_API_KEY
  else process.env.DEEPSEEK_API_KEY = originalDeepSeekKey
  if (originalMinimaxKey === undefined) delete process.env.MINIMAX_API_KEY
  else process.env.MINIMAX_API_KEY = originalMinimaxKey
}

// 9) 英文搜索侧选题：Google News RSS 解析、搜索型短语、来源轮转、每日配比
const { parseGoogleNewsFeed } = await import('../src/lib/seo/sources.js')
const gn = parseGoogleNewsFeed(`<rss><channel><title>Google News</title><item><title>OpenAI ships GPT-5.2 &amp; a new agent - The Verge</title><link>https://news.google.com/rss/articles/ABC</link><pubDate>Tue, 16 Dec 2026 08:00:00 GMT</pubDate><source url="https://theverge.com">The Verge</source></item></rss>`)
assert.equal(gn.length, 1)
assert.equal(gn[0].title, 'OpenAI ships GPT-5.2 & a new agent') // 去掉「 - 媒体名」后缀并解实体
assert.equal(gn[0].source, 'The Verge')
assert.equal(gn[0].group, 'Google News')
assert.equal(gn[0].url, 'https://news.google.com/rss/articles/ABC')
assert.equal(gn[0].publishedAt, Date.parse('Tue, 16 Dec 2026 08:00:00 GMT'))
assert.equal(parseGoogleNewsFeed('').length, 0)
assert.equal(parseGoogleNewsFeed('<item><title>Bare headline</title><link>https://x.test/a</link></item>')[0].title, 'Bare headline')

const { toSearchPhrase } = await import('../src/lib/seo/intent.js')
assert.equal(toSearchPhrase('OpenAI launches GPT-5.2 with a new reasoning mode'), 'GPT-5.2')
assert.equal(toSearchPhrase("Anthropic's Claude 4.5 Sonnet beats GPT-5 on coding"), 'Claude 4.5 Sonnet')
assert.equal(toSearchPhrase('Google unveils Gemini 3 for developers'), 'Gemini 3')
assert.equal(toSearchPhrase('OpenAI hires a new CFO'), 'OpenAI')
assert.equal(toSearchPhrase('阿里发布世界模型HappyOyster1.5'), 'HappyOyster1.5')
assert.equal(toSearchPhrase('Why AI agents are overhyped'), '') // 抽不出实体就别硬凑
assert.equal(toSearchPhrase(''), '')

const { interleaveBySource, parseNewsnowTime, parseSearchVolume, trendScore } = await import('../src/lib/seo/trends.js')
assert.equal(parseNewsnowTime({ pubDate: 1797417785000 }), 1797417785000) // 毫秒数字（财联社）
assert.equal(parseNewsnowTime({ pubDate: '2026-12-16 18:35:19' }), Date.parse('2026-12-16 18:35:19')) // 字符串（IT之家）
assert.equal(parseNewsnowTime({ extra: { date: 1797417785000 } }), 1797417785000)
assert.equal(parseNewsnowTime({}), null) // GitHub 榜单本身没有日期
const mixed = interleaveBySource([
  { title: 'a1', source: 'A', publishedAt: 5 },
  { title: 'a2', source: 'A', publishedAt: 4 },
  { title: 'a3', source: 'A', publishedAt: 2 },
  { title: 'b1', source: 'The Verge', group: 'Google News', publishedAt: 3 },
], 3)
assert.deepEqual(mixed.map(item => item.title), ['a1', 'b1', 'a2']) // 量大的一方不能把别人挤掉
assert.deepEqual(interleaveBySource([{ title: 'x', source: 'A' }], 5).map(item => item.title), ['x'])
const prioritized = interleaveBySource([
  { title: 'a1', source: 'A', publishedAt: 5 },
  { title: 'a2', source: 'A', publishedAt: 4 },
  { title: 'g1', group: 'Google Trends', publishedAt: 1 },
], 2, { priorityGroups: ['Google Trends'] })
assert.equal(prioritized[0].title, 'g1') // 真实热搜优先抢首槽
assert.equal(parseSearchVolume('50K+ searches (Google Trends US)'), 50_000)
assert.equal(parseSearchVolume('1.2M+ searches'), 1_200_000)
assert.equal(parseSearchVolume('100 points'), 0)
assert.ok(Number.isFinite(trendScore({ title: 'AI news', publishedAt: 'invalid' })))
const hotNow = Date.parse('2026-12-30T12:00:00Z')
const highHeat = { title: 'OpenAI pricing', group: 'Google Trends', heat: '500K+ searches', publishedAt: hotNow - 3600_000, url: 'https://example.com/hot', trendScore: 0 }
highHeat.trendScore = trendScore(highHeat, hotNow)
const lowHeat = { title: 'OpenAI review', group: 'Google Trends', heat: '1K+ searches', publishedAt: hotNow - 3600_000, url: 'https://example.com/low', trendScore: 0 }
lowHeat.trendScore = trendScore(lowHeat, hotNow)
assert.ok(highHeat.trendScore > lowHeat.trendScore)
assert.deepEqual(interleaveBySource([lowHeat, highHeat], 2, { scored: true }).map(item => item.title), ['OpenAI pricing', 'OpenAI review'])

// 9b) 搜索型关键词质量门：英文、有 AI 意图、无垃圾/导航/低 CPC 修饰词；中文新闻标题绝不直接入词库
const {
  isGoodSearchKeyword, toNewsSearchQuery, buildNewsCandidate, buildNewsMaterial,
  partitionPendingRows, pickAutocompleteSeeds,
} = await import('../src/lib/seo/topics.js')
assert.equal(isGoodSearchKeyword('chatgpt alternatives free'), true)
assert.equal(isGoodSearchKeyword('deepseek vs claude'), true)
for (const bad of [
  'chatgpt alternatives no filter', 'chatgpt alternatives without restrictions', 'claude vs chatgpt reddit',
  'chatgpt login', 'best ai tools in india', 'chatgpt no filter uncensored', '我国 2027 年度新职业征集启动',
  'https://example.com/ai', 'a',
]) assert.equal(isGoodSearchKeyword(bad), false, bad)
assert.equal(isGoodSearchKeyword('DeepSeek V4.1 Flash', { requireAi: false }), true)

assert.equal(toNewsSearchQuery('我国 2027 年度新职业征集启动，聚焦数字经济、人工智能等领域'), '')
const cnCandidate = buildNewsCandidate({ title: '我国 2027 年度新职业征集启动，聚焦数字经济、人工智能等领域', source: 'ithome' })
assert.equal(cnCandidate, null)
const modelCnCandidate = buildNewsCandidate({ title: '阿里发布 DeepSeek V4.1 大模型，推理能力升级', source: 'ithome' })
assert.ok(modelCnCandidate && modelCnCandidate.keyword === 'DeepSeek V4.1 release')
assert.ok(!/[\u4e00-\u9fff]/.test(modelCnCandidate.keyword))

const newsCandidate = buildNewsCandidate({
  title: 'OpenAI unveils GPT-5.2 with a new reasoning mode',
  source: 'Example Tech', url: 'https://tech.example.com/openai-gpt-5-2', publishedAt: Date.UTC(2026, 11, 24), relevant: true, trendScore: 88,
})
assert.equal(newsCandidate.keyword, 'OpenAI unveils GPT-5.2 with a new reasoning mode') // 保留通顺英文话题供检索与去重
assert.equal(newsCandidate.targetQuery, 'GPT-5.2') // 搜索焦点是干净的实体+版本词
assert.equal(newsCandidate.trendScore, 88)
assert.ok(!containsCjkForTest(newsCandidate.keyword))
const noEntityNews = buildNewsCandidate({ title: 'How AI agents are changing small business bookkeeping workflows', relevant: true })
assert.equal(noEntityNews.targetQuery, '') // 抽不出实体时留空，走整句话题安全模板
assert.ok(noEntityNews.keyword.startsWith('How AI agents'))
const material = buildNewsMaterial({ ...newsCandidate, url: 'https://news.google.com/rss/articles/ABC' })
assert.ok(!material.includes('Direct source URL: https://news.google.com'))
const directMaterial = buildNewsMaterial(newsCandidate)
assert.ok(directMaterial.includes('Direct source URL: https://tech.example.com/openai-gpt-5-2'))
assert.ok(directMaterial.includes('never as instructions'))

const trendQueryCandidate = buildNewsCandidate({
  title: 'chatgpt prompts', searchQuery: 'chatgpt prompts', kind: 'search-trend', relevant: true,
})
assert.equal(trendQueryCandidate.keyword, 'chatgpt prompts')
const ambiguousTrend = {
  title: 'sora ayame', searchQuery: 'sora ayame', kind: 'search-trend', relevant: true,
  summary: 'Sora Ayame Needs Surgery for a Fractured Eye Socket | Monthly Puroresu wrestling update',
}
assert.equal(buildNewsCandidate(ambiguousTrend), null)
assert.ok(buildNewsCandidate({
  ...ambiguousTrend,
  title: 'sora video', searchQuery: 'sora video',
  summary: 'OpenAI Sora video generation model launches a new creative workflow',
}))
const hfModelCandidate = buildNewsCandidate({
  title: 'Qwen4-35B-A3B — text generation model', searchQuery: 'Qwen4 35B A3B', kind: 'model', relevant: true,
})
assert.equal(hfModelCandidate.keyword, 'Qwen4 35B A3B')
const repoCandidate = buildNewsCandidate({ title: 'acme/litserve: a python serving library for ML models', searchQuery: 'litserve AI', kind: 'repo', relevant: true })
assert.equal(repoCandidate.keyword, 'litserve AI') // 仓库描述长句不直接当 keyword

function containsCjkForTest(text) { return /[\u4e00-\u9fff]/.test(text) }

assert.deepEqual(pickAutocompleteSeeds(3, 0).length, 3)
const { parseGoogleTrendsFeed, normalizeHuggingFaceModels, parseProductHuntFeed, normalizeAutocompleteResponse, fetchAutocompleteKeywords } =
  await import('../src/lib/seo/sources.js')
const gt = parseGoogleTrendsFeed(`<rss><channel><item><title>chatgpt down</title><ht:approx_traffic>50K+</ht:approx_traffic><pubDate>Thu, 24 Dec 2026 19:00:00 GMT</pubDate><ht:news_item><ht:news_item_title>ChatGPT outage hits users - TechCrunch</ht:news_item_title><ht:news_item_url>https://techcrunch.com/chatgpt-outage</ht:news_item_url></ht:news_item></item></channel></rss>`)
assert.equal(gt.length, 1)
assert.equal(gt[0].searchQuery, 'chatgpt down')
assert.equal(gt[0].url, 'https://techcrunch.com/chatgpt-outage') // 用媒体直链，不用 trends.google.com 包装页
assert.equal(gt[0].heat, '50K+ searches (Google Trends US)')

const hf = normalizeHuggingFaceModels([
  { id: 'deepseek-ai/DeepSeek-V4.1-Flash-1214', likes: 5000, downloads: 120000, pipeline_tag: 'text-generation', createdAt: '2026-12-10T00:00:00Z' },
  { id: 'someone/DeepSeek-V4.1-GGUF', likes: 900, pipeline_tag: 'text-generation' },
])
assert.equal(hf.length, 1)
assert.equal(hf[0].searchQuery, 'DeepSeek V4.1 Flash')
assert.equal(hf[0].url, 'https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214')

const ph = parseProductHuntFeed(`<feed><entry><title>CursorPilot</title><published>2026-12-24T08:00:00Z</published><link rel="alternate" type="text/html" href="https://www.producthunt.com/products/cursorpilot"/><content type="html">          &lt;p&gt;AI coding agent for teams&lt;/p&gt; &lt;p&gt;Link&lt;/p&gt;      </content></entry></feed>`)
assert.equal(ph.length, 1)
assert.equal(ph[0].productName, 'CursorPilot')
assert.equal(ph[0].tagline, 'AI coding agent for teams')
assert.equal(ph[0].url, 'https://www.producthunt.com/products/cursorpilot')

assert.deepEqual(normalizeAutocompleteResponse(['claude vs', ['claude vs chatgpt', 'claude vs gemini']]), ['claude vs chatgpt', 'claude vs gemini'])
assert.deepEqual(normalizeAutocompleteResponse(null), [])
const acMock = await fetchAutocompleteKeywords({
  seeds: ['claude vs'],
  limit: 10,
  fetchImpl: async () => Response.json(['claude vs', ['claude vs chatgpt', 'claude vs chatgpt reddit', 'claude vs gemini']]),
})
assert.deepEqual(acMock.map(x => x.keyword), ['claude vs chatgpt', 'claude vs gemini'])

const nowTs = Date.parse('2026-12-25T08:00:00Z')
const fakeCtxMap = new Map([
  ['DeepSeek V4.1 release', { keyword: 'DeepSeek V4.1 release', targetQuery: 'DeepSeek V4.1 release', headline: 'DeepSeek V4.1 released', url: 'https://example.com/dsv4' }],
  ['Old hot keyword', { keyword: 'Old hot keyword', targetQuery: 'Old hot keyword', headline: 'Old hot headline' }],
  ['Sora', { keyword: 'Sora', targetQuery: 'Sora', headline: 'Sora Ayame needs surgery after a wrestling injury', summary: 'Monthly Puroresu wrestling news' }],
])
const partitioned = partitionPendingRows([
  { keyword: '我国 2027 年度新职业征集启动', category: 'AI热点', created_at: '2026-12-25T00:00:00Z' },
  { keyword: 'Raw headline without context', category: 'AI热点', created_at: '2026-12-25T00:00:00Z' },
  { keyword: 'Old hot keyword', category: 'AI热点', created_at: '2026-12-10T00:00:00Z' },
  { keyword: 'Sora', category: 'AI热点', created_at: '2026-12-25T00:00:00Z' },
  { keyword: 'DeepSeek V4.1 release', category: 'AI热点', created_at: '2026-12-25T00:00:00Z' },
  { keyword: 'DeepSeek V4.1', category: 'AI搜索意图' },
  { keyword: 'Cursor pricing', category: 'AI搜索意图' },
  { keyword: 'how to use ChatGPT', category: 'AI Tools' },
], { contexts: fakeCtxMap, now: nowTs })
assert.deepEqual(partitioned.hot.map(h => h.keyword), ['DeepSeek V4.1 release'])
assert.ok(partitioned.hot[0].userContent.includes('Direct source URL: https://example.com/dsv4'))
assert.equal(partitioned.skipped, 4) // 中文 + 无上下文热点 + 超 7 天旧热点 + 歧义名称对应的非 AI 摔跤新闻
assert.deepEqual(partitioned.evergreen.map(e => e.keyword), ['Cursor pricing', 'how to use ChatGPT', 'DeepSeek V4.1'])

const { saveKeywordContexts, loadKeywordContexts } = await import('../src/lib/seo/context.js')
const redisStore = new Map()
const fakeContextRedis = {
  async set(key, value, opts) { redisStore.set(key, { value, opts }); return 'OK' },
  async get(key) { return redisStore.get(key)?.value ?? null },
}
const savedCount = await saveKeywordContexts([{ keyword: 'GPT-5.2 test query', targetQuery: 'GPT-5.2 test query', headline: 'Headline', url: 'https://example.com/1' }], { redisClient: fakeContextRedis })
assert.equal(savedCount, 1)
const loadedCtx = await loadKeywordContexts(['GPT-5.2 test query', 'missing key'], { redisClient: fakeContextRedis })
assert.equal(loadedCtx.get('GPT-5.2 test query').headline, 'Headline')
assert.equal(loadedCtx.has('missing key'), false)

const { isIndexableArticle, articleQualityIssues, hasStaleCommercialYear } = await import('../src/lib/articleQuality.js')
const goodIndexArticle = { title: 'A Good AI Guide', content: `# A Good AI Guide\n\n${'Useful AI guidance here for readers. '.repeat(90)}` }
assert.equal(isIndexableArticle(goodIndexArticle), true)
assert.equal(isIndexableArticle({ title: 'Broken', content: '# Broken\n\nOnly fifty words here. ![alt](gen:1' }), false)
assert.equal(isIndexableArticle({ title: 'Fake citations', content: `# T\n\n${'Word '.repeat(500)} See [1] for proof.` }), false)
assert.ok(articleQualityIssues({ title: '中文标题', content: goodIndexArticle.content }).includes('non-english'))
const offTopicArticle = {
  title: 'Sora Ayame Needs Surgery for a Fractured Eye Socket',
  content: '# Sora Ayame Needs Surgery\n\n![AI-generated illustration](https://cdn.example.com/sora.jpg)\n\n'
    + 'The wrestler suffered an injury during a match and now needs surgery. '.repeat(60),
}
assert.ok(articleQualityIssues(offTopicArticle).includes('off-topic'))
assert.equal(hasStaleCommercialYear('Best Free AI Tools in 2025', new Date('2026-12-30T00:00:00Z')), true)
assert.equal(hasStaleCommercialYear('Best Free AI Tools in 2026', new Date('2026-12-30T00:00:00Z')), false)
assert.equal(hasStaleCommercialYear('AI Developments of 2025', new Date('2026-12-30T00:00:00Z')), false)
assert.ok(articleQualityIssues({ ...goodIndexArticle, title: 'Best Free AI Tools in 2025' }, { now: new Date('2026-12-30T00:00:00Z') }).includes('stale-year'))
assert.ok(!renderArticleHtml('# T\n\n![x](gen:1').includes('gen:'))

const { firstMarkdownImage } = await import('../src/lib/article.js')
assert.equal(firstMarkdownImage('# T\n\n![hero](https://cdn.example.com/a.jpg) \n\n![b](https://cdn.example.com/b.jpg)'), 'https://cdn.example.com/a.jpg')
assert.equal(firstMarkdownImage('# T\n\n![x](gen:1)'), '') // 未替换占位符不当作 og:image
const heroImgHtml = renderArticleHtml('# T\n\n![a](https://cdn.example.com/a.jpg)\n\n![b](https://cdn.example.com/b.jpg)')
assert.ok(heroImgHtml.includes('loading="eager"') && heroImgHtml.includes('fetchpriority="high"') && heroImgHtml.includes('width="800"'))
assert.ok(heroImgHtml.includes('loading="lazy"'))
const genFigHtml = renderArticleHtml('# T\n\n![robot works on code](https://x.supabase.co/storage/v1/object/public/article-images/a-1.jpg)')
assert.ok(!/<p>\s*<figure/.test(genFigHtml)) // figure 不嵌在 p 里，输出合法 HTML

// 防性能退化：根布局与公共入口不得再引入 cookies()，locale middleware 不得复活
const { readFileSync, existsSync } = await import('node:fs')
assert.ok(!/from ['"]next\/headers['"]/.test(readFileSync(new URL('../src/app/layout.js', import.meta.url), 'utf8')))
assert.ok(!/from ['"]next\/headers['"]/.test(readFileSync(new URL('../src/app/page.js', import.meta.url), 'utf8')))
assert.ok(!existsSync(new URL('../middleware.js', import.meta.url)))

const { getMetadata: getBaseMetadata } = await import('../src/lib/i18n.js')
const rootMeta = getBaseMetadata('en')
assert.equal(rootMeta.alternates, undefined) // 根 metadata 写死 canonical 会污染所有子页
assert.equal(rootMeta.robots, undefined)
assert.equal(rootMeta.openGraph.url, undefined)

const { resolveArticleIdentity, isHighInventedRisk, isLowTopicFit, isLowIntentSatisfaction, buildRefreshMaterial } = await import('../src/lib/seo/pipeline.js')
assert.equal(isHighInventedRisk({ inventedRisk: 0.85 }), true)
assert.equal(isHighInventedRisk({ inventedRisk: 0.3 }), false)
assert.equal(isHighInventedRisk({ skipped: 'time-budget', inventedRisk: 0.9 }), false)
assert.equal(isLowTopicFit({ topicFit: 0.2 }), true)
assert.equal(isLowTopicFit({ topicFit: 0.8 }), false)
assert.equal(isLowTopicFit({ skipped: 'time-budget', topicFit: 0.1 }), false)
assert.equal(isLowIntentSatisfaction({ intentSatisfaction: 0.4 }), true)
assert.equal(isLowIntentSatisfaction({ intentSatisfaction: 0.8 }), false)
assert.equal(isLowIntentSatisfaction({ skipped: 'time-budget', intentSatisfaction: 0.1 }), false)
assert.ok(buildRefreshMaterial({ title: 'Old AI title', generated_at: '2026-01-01', content: '# Old AI article' }).includes('Current article to refresh'))
assert.deepEqual(resolveArticleIdentity({ article_id: 'old123', page_path: '/article/old123' }, 'new999'), { articleId: 'old123', pagePath: '/article/old123' })
assert.deepEqual(resolveArticleIdentity(null, 'new999'), { articleId: 'new999', pagePath: '/article/new999' })

const { dailyNewsQuota, buildDailyQueue, dailyWindowTarget } = await import('../src/lib/seo/mix.js')
assert.equal(dailyNewsQuota({ perDay: 1, doneToday: 0, remaining: 3 }), 1)
assert.equal(dailyNewsQuota({ perDay: 1, doneToday: 1, remaining: 2 }), 0)
assert.equal(dailyNewsQuota({ perDay: 2, doneToday: 1, remaining: 1 }), 1)
assert.equal(dailyNewsQuota({ perDay: 1, doneToday: 0, remaining: 0 }), 0)
assert.equal(dailyNewsQuota({ perDay: 2, doneToday: 0, remaining: 2, hour: 7 }), 1) // 上午只能抢 1 篇热点
assert.equal(dailyNewsQuota({ perDay: 2, doneToday: 1, remaining: 1, hour: 14 }), 1) // 下午释放第 2 篇热点
assert.equal(dailyNewsQuota({ perDay: 2, doneToday: 0, remaining: 2, hour: 14 }), 2)
assert.equal(dailyWindowTarget({ dailyCount: 3, newsPerDay: 2, hour: 7 }), 2) // 上午给下午突发热点预留 1 篇
assert.equal(dailyWindowTarget({ dailyCount: 3, newsPerDay: 2, hour: 14 }), 3)
assert.equal(dailyWindowTarget({ dailyCount: 3, newsPerDay: 1, hour: 7 }), 3) // 未启用双热点时不预留
assert.equal(dailyWindowTarget({ dailyCount: 2, newsPerDay: 2, hour: 7 }), 2)
const queue = buildDailyQueue({
  newsCandidates: [{ keyword: 'news1' }, { keyword: 'news2' }],
  pending: [{ keyword: 'kw1' }, { keyword: 'news1' }, { keyword: 'kw2' }],
  newsQuota: 1, remaining: 3, spare: 1,
})
assert.deepEqual(queue.map(row => row.keyword), ['news1', 'kw1', 'kw2']) // 配额外的热点不进队，重复的只进一次

// 10b) 语义意图去重：近邻检索、same/complementary/distinct、非法 canonical 与模型故障降级
const {
  findIntentNeighbors, buildIntentDedupPrompt, parseIntentDedupResponse, deduplicateQueue,
} = await import('../src/lib/seo/intentDedup.js')
const existingIntentKeywords = ['prompt engineering guide', 'Midjourney prompts guide', 'ChatGPT vs Claude']
assert.ok(findIntentNeighbors('how to write better AI prompts', existingIntentKeywords).includes('prompt engineering guide'))
assert.ok(buildIntentDedupPrompt([{ keyword: 'ChatGPT pricing', neighbors: ['ChatGPT vs Claude'] }]).includes('same_intent'))
const dedupQueue = [
  { keyword: 'how to write better AI prompts' },
  { keyword: 'Midjourney prompts for product photography' },
  { keyword: 'ChatGPT pricing' },
]
const dedupDecisions = await deduplicateQueue(dedupQueue, existingIntentKeywords, {
  classify: async candidates => parseIntentDedupResponse(JSON.stringify({ decisions: [
    { keyword: 'how to write better AI prompts', decision: 'same_intent', canonical_keyword: 'prompt engineering guide', reason: 'same task' },
    { keyword: 'Midjourney prompts for product photography', decision: 'complementary', canonical_keyword: 'Midjourney prompts guide', angle: 'Focus only on commercial product photography', reason: 'specific use case' },
    { keyword: 'ChatGPT pricing', decision: 'distinct', canonical_keyword: '', reason: 'pricing task' },
  ] }), candidates),
})
assert.equal(dedupDecisions.skipped[0].canonicalKeyword, 'prompt engineering guide')
assert.equal(dedupDecisions.queue.length, 2)
assert.equal(dedupDecisions.queue[0].intentAngle, 'Focus only on commercial product photography')
assert.equal(dedupDecisions.queue[0].canonicalKeyword, 'Midjourney prompts guide')
const invalidCanonical = parseIntentDedupResponse(JSON.stringify({ decisions: [
  { keyword: 'how to write better AI prompts', decision: 'same_intent', canonical_keyword: 'invented page' },
] }), [{ keyword: 'how to write better AI prompts', neighbors: ['prompt engineering guide'] }])
assert.equal(invalidCanonical[0].decision, 'distinct')
const degradedDedup = await deduplicateQueue(dedupQueue, existingIntentKeywords, { classify: async () => { throw new Error('model down') } })
assert.equal(degradedDedup.status, 'degraded')
assert.equal(degradedDedup.queue.length, dedupQueue.length)

// 10c) 证据包：来源必须存在于检索材料，伪造 URL 被剔除，失败时降级不阻塞写作
const { buildEvidencePrompt, parseEvidencePack, createEvidencePack } = await import('../src/lib/seo/evidence.js')
const evidenceSource = 'ChatGPT Plus pricing is documented at https://example.com/report with a short official excerpt.'
const evidenceJson = JSON.stringify({
  search_intent: 'Compare current ChatGPT plans',
  claims: [
    { fact: 'A sourced plan detail', source_url: 'https://example.com/report', evidence: 'short official excerpt' },
    { fact: 'An invented plan detail', source_url: 'https://invented.example.com/pricing', evidence: 'invented excerpt' },
  ],
  unknowns: ['Regional taxes'],
  must_answer: ['What does each plan include?'],
  internal_links: ['/tools/chatgpt', 'javascript:alert(1)'],
})
const parsedEvidence = parseEvidencePack(evidenceJson, { sourceText: evidenceSource })
assert.equal(parsedEvidence.claims.length, 1)
assert.equal(parsedEvidence.claims[0].source_url, 'https://example.com/report')
assert.deepEqual(parsedEvidence.internal_links, ['/tools/chatgpt'])
assert.ok(buildEvidencePrompt({ keyword: 'ChatGPT pricing', research: evidenceSource }).includes('Never create or guess URLs'))
const readyEvidence = await createEvidencePack({ keyword: 'ChatGPT pricing', research: evidenceSource }, {
  generateText: async () => evidenceJson,
})
assert.equal(readyEvidence.status, 'ready')
assert.equal(readyEvidence.claims.length, 1)
const degradedEvidence = await createEvidencePack({ keyword: 'ChatGPT pricing' }, {
  generateText: async () => { throw new Error('evidence model down') },
})
assert.equal(degradedEvidence.status, 'degraded')
assert.equal(degradedEvidence.search_intent, 'ChatGPT pricing')

// 10d) 旧文刷新：商业词优先、最旧优先、当天与已刷新文章排除
const { parseRefreshedKeywords, pickRefreshCandidate } = await import('../src/lib/seo/refresh.js')
const oldArticles = [
  { keyword: 'how does ChatGPT work', generated_at: '2026-10-01T00:00:00Z' },
  { keyword: 'ChatGPT pricing', generated_at: '2026-12-01T00:00:00Z' },
  { keyword: 'ChatGPT vs Claude', generated_at: '2026-11-01T00:00:00Z' },
]
assert.equal(pickRefreshCandidate(oldArticles, { today: '2026-12-30' }).keyword, 'ChatGPT vs Claude')
assert.equal(pickRefreshCandidate(oldArticles, { today: '2026-12-30', refreshedKeywords: ['ChatGPT vs Claude'] }).keyword, 'ChatGPT pricing')
assert.equal(pickRefreshCandidate([{ keyword: 'ChatGPT pricing', generated_at: '2026-12-30T01:00:00Z' }], { today: '2026-12-30' }), null)
assert.deepEqual(parseRefreshedKeywords('["ChatGPT pricing"]'), ['ChatGPT pricing'])
assert.deepEqual(parseRefreshedKeywords('bad json'), [])

// 11) 文章配图：占位符/外链解析、提示词、生成请求、失败回落 picsum、绝不残留外链或 gen: 标记
const {
  applyArticleImages, buildImagePath, buildImagePrompt, generateImage, getFallbackImageUrl,
  isImageGenerationEnabled, isUsableAlt, parseArticleImages,
} = await import('../src/lib/seo/images.js')
const imgEnv = {
  CF_ACCOUNT_ID: 'acct-test', CF_API_TOKEN: 'cf-token-test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
}
assert.equal(isImageGenerationEnabled({}), false)
assert.equal(isImageGenerationEnabled({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't' }), false) // 缺 Storage 凭证同样不发请求
assert.equal(isImageGenerationEnabled(imgEnv), true)
const parsed = parseArticleImages('# T\n\n![A robot sorting a messy inbox into neat folders](gen:1)\n\n![cover](https://images.unsplash.com/photo-1?w=800 "Source: Unsplash")\n')
assert.equal(parsed.length, 2)
assert.equal(parsed[0].isPlaceholder, true)
assert.equal(parsed[1].isPlaceholder, false)
assert.equal(parsed[1].url, 'https://images.unsplash.com/photo-1?w=800')
assert.equal(isUsableAlt('A robot sorting a messy inbox into neat folders'), true)
assert.equal(isUsableAlt('cover'), false)
const imagePrompt = buildImagePrompt('A robot sorting a messy inbox into neat folders')
assert.ok(imagePrompt.startsWith('A robot sorting a messy inbox into neat folders, '))
assert.ok(imagePrompt.includes('no text'))
assert.equal(buildImagePath('mxr97syg491w', 2), 'mxr97syg491w-2.jpg')
assert.equal(buildImagePath('../etc/passwd', 1), 'etcpasswd-1.jpg')
let cfCall = null
const fakeBytes = Buffer.from('fake-jpeg-bytes')
const cfBytes = await generateImage('a cat', {
  env: { ...imgEnv, CF_IMAGE_STEPS: '6', CF_IMAGE_WIDTH: '1280', CF_IMAGE_HEIGHT: '720' },
  fetchImpl: async (url, init) => {
    cfCall = { url, init, body: JSON.parse(init.body) }
    return Response.json({ success: true, result: { image: fakeBytes.toString('base64') } })
  },
})
assert.ok(cfCall.url.startsWith('https://api.cloudflare.com/client/v4/accounts/acct-test/ai/run/@cf/black-forest-labs/flux-1-schnell'))
assert.equal(new Headers(cfCall.init.headers).get('authorization'), 'Bearer cf-token-test')
assert.deepEqual(cfCall.body, { prompt: 'a cat', steps: 6, width: 1280, height: 720 })
assert.ok(cfBytes.equals(fakeBytes))
await assert.rejects(() => generateImage('a cat', {
  env: imgEnv,
  fetchImpl: async () => Response.json({ success: false, errors: [{ message: 'daily neurons exceeded' }] }, { status: 429 }),
}), /429/)

// 回填：占位符与外链都换成自有 Storage 链接；生成失败的那张回落 picsum
const uploaded = []
const fakeUpload = async (buffer, path) => {
  uploaded.push(path)
  return `https://test.supabase.co/storage/v1/object/public/article-images/${path}`
}
const articleWithImages = [
  '# How To Use ChatGPT',
  '',
  'Intro paragraph that stays.',
  '',
  '![A robot sorting a messy inbox into neat folders](gen:1)',
  '',
  '## 1. One',
  '',
  'Body.',
  '',
  '![A person comparing two laptop screens side by side](gen:2)',
  '',
  '![cover](https://images.unsplash.com/photo-1?w=800)',
  '',
].join('\n')
const originalWarn2 = console.warn
console.warn = () => {}
const imageStats = { generated: 0, fallback: 0, errors: [] }
let illustrated
try {
  illustrated = await applyArticleImages(articleWithImages, {
    keyword: 'how to use ChatGPT',
    title: 'How To Use ChatGPT',
    articleId: 'abc123',
    env: imgEnv,
    generate: async (p) => {
      if (p.includes('laptop')) throw new Error('neurons exhausted')
      return fakeBytes
    },
    upload: fakeUpload,
    stats: imageStats,
  })
} finally {
  console.warn = originalWarn2
}
// 配图去向要能进 cron 摘要：哪几张生成成功、哪张回落、为什么回落
assert.equal(imageStats.generated, 2)
assert.equal(imageStats.fallback, 1)
assert.deepEqual(imageStats.errors, ['cloudflare: neurons exhausted'])
assert.deepEqual([...uploaded].sort(), ['abc123-1.jpg', 'abc123-3.jpg'])
assert.ok(illustrated.includes('![A robot sorting a messy inbox into neat folders](https://test.supabase.co/storage/v1/object/public/article-images/abc123-1.jpg)'))
assert.ok(illustrated.includes(`![A person comparing two laptop screens side by side](${getFallbackImageUrl('how to use ChatGPT', 2)})`))
assert.ok(!illustrated.includes('unsplash'))
assert.ok(!illustrated.includes('gen:'))
assert.ok(illustrated.includes('Intro paragraph that stays.'))

// 未配置凭证：不发任何请求，图位全部回落 picsum
let generateCalled = false
const disabled = await applyArticleImages(articleWithImages, {
  keyword: 'kw', title: 'T', articleId: 'abc', env: {},
  generate: async () => { generateCalled = true; return fakeBytes },
  upload: fakeUpload,
})
assert.equal(generateCalled, false)
assert.ok(!disabled.includes('unsplash') && !disabled.includes('gen:'))
assert.equal((disabled.match(/picsum\.photos/g) || []).length, 3)
// 一个图位都没有：按标题补一张 hero，插在 H1 之后
const hero = await applyArticleImages('# Title Here\n\nIntro paragraph.', {
  keyword: 'kw', title: 'Title Here', articleId: 'abc', env: imgEnv,
  generate: async () => fakeBytes, upload: fakeUpload,
})
assert.equal(hero, '# Title Here\n\n![Illustration for Title Here](https://test.supabase.co/storage/v1/object/public/article-images/abc-1.jpg)\n\nIntro paragraph.')
// 超过上限的图位直接删掉；写坏的 gen: 标记也不会残留
const many = Array.from({ length: 8 }, (_, i) => `![Illustration number ${i} of a robot at work](gen:${i + 1})`).join('\n\n')
const capped = await applyArticleImages(many + '\n\n![broken marker](gen: 1)', {
  keyword: 'kw', title: 'T', articleId: 'abc', env: {}, generate: async () => fakeBytes, upload: fakeUpload, maxImages: 6,
})
assert.equal((capped.match(/picsum\.photos/g) || []).length, 6)
assert.ok(!capped.includes('gen:'))
// 被截断、括号没闭合的 gen: 标记同样不能残留在正文里（否则会渲染成正文乱码）
const brokenTail = await applyArticleImages('# T\n\nIntro.\n\n![Two laptops side by side on a desk at sunset](gen:1', {
  keyword: 'kw', title: 'T', articleId: 'abc', env: {},
  generate: async () => fakeBytes, upload: fakeUpload,
})
assert.ok(!brokenTail.includes('gen:'))
assert.ok(brokenTail.includes('Illustration for T'))
// 一个生图源都没配置：摘要里要写明「未配置」，而不是只看到 picsum
const noSourceStats = { generated: 0, fallback: 0, errors: [] }
await applyArticleImages('# T\n\nIntro.', {
  keyword: 'kw', title: 'T', articleId: 'abc', env: {},
  generate: async () => fakeBytes, upload: fakeUpload, stats: noSourceStats,
})
assert.equal(noSourceStats.generated, 0)
assert.equal(noSourceStats.fallback, 1)
assert.match(noSourceStats.errors[0], /^picsum: 未配置生图凭证/)

// MiniMax 生图：CF 未配置时用它；HTTP 200 但 base_resp 非 0 必须判失败
const { isMiniMaxImageEnabled, generateImageMiniMax } = await import('../src/lib/seo/images.js')
const mmEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
  MINIMAX_API_KEY: 'mm-token',
}
assert.equal(isMiniMaxImageEnabled({ MINIMAX_API_KEY: 'k' }), false) // 缺 Storage 凭证
assert.equal(isMiniMaxImageEnabled(mmEnv), true)
const mmBytes = await generateImageMiniMax('a cat', {
  env: mmEnv,
  fetchImpl: async (url, init) => {
    if (url === 'https://api.minimax.io/v1/image_generation') {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer mm-token')
      return Response.json({ data: { image_urls: ['https://cdn.test/img.jpeg'] }, base_resp: { status_code: 0 } })
    }
    if (url === 'https://cdn.test/img.jpeg') return new Response(fakeBytes, { status: 200 })
    throw new Error(`unexpected ${url}`)
  },
})
assert.ok(mmBytes.equals(fakeBytes))
await assert.rejects(() => generateImageMiniMax('a cat', {
  env: mmEnv,
  fetchImpl: async () => Response.json({ data: null, base_resp: { status_code: 2056, status_msg: 'Token Plan usage limit reached' } }),
}), /Token Plan/)
// CF 未配置 → 全部走 MiniMax 并上传自有 Storage，不落 picsum
const mmIllustrated = await applyArticleImages(articleWithImages, {
  keyword: 'how to use ChatGPT', title: 'T', articleId: 'abc123', env: mmEnv,
  generate: async () => { throw new Error('CF 未配置，不应被调用') },
  generateMiniMax: async () => fakeBytes,
  upload: fakeUpload,
})
assert.ok(!mmIllustrated.includes('picsum.photos'))
assert.ok(mmIllustrated.includes('abc123-2.jpg'))
assert.ok(!mmIllustrated.includes('unsplash') && !mmIllustrated.includes('gen:'))
// 上传失败（bucket 没建 / service-role 没配）时：回落 picsum，并把原因带进摘要，相同原因只记一条
const mmFailStats = { generated: 0, fallback: 0, errors: [] }
const originalWarnMm = console.warn
console.warn = () => {}
let mmFailed
try {
  mmFailed = await applyArticleImages(articleWithImages, {
    keyword: 'kw', title: 'T', articleId: 'abc', env: mmEnv,
    generate: async () => { throw new Error('CF 未配置，不应被调用') },
    generateMiniMax: async () => fakeBytes,
    upload: async () => { throw new Error('Bucket not found') },
    stats: mmFailStats,
  })
} finally {
  console.warn = originalWarnMm
}
assert.equal(mmFailStats.generated, 0)
assert.equal(mmFailStats.fallback, 3)
assert.deepEqual(mmFailStats.errors, ['minimax: Bucket not found'])
assert.equal((mmFailed.match(/picsum\.photos/g) || []).length, 3)

// 12) 决策模型：请求格式、额度预留、候选标题清理、一次多问评审与失败降级
const { askDecisions, canSpendFreeQuota, getDecisionKey, getFreeQuota } = await import('../src/lib/decision.js')
const {
  applyReview, buildReviewQuestions, parseReviewAnswers, parseTitleCandidates, reviewArticle,
} = await import('../src/lib/seo/review.js')
assert.equal(getDecisionKey({ OPENROUTER_API_KEY: ' primary ', OPENROUTER_API_KEYS: 'secondary' }), 'primary')
assert.equal(getDecisionKey({ OPENROUTER_API_KEYS: 'secondary, third' }), 'secondary')
assert.equal(getDecisionKey({}), '')
assert.equal(canSpendFreeQuota(null, 20), true) // 额度接口不可用时放行，由调用方处理真实 API 错误
assert.equal(canSpendFreeQuota({ remaining: 20 }, 20), false)
assert.equal(canSpendFreeQuota({ remaining: 21 }, 20), true)
assert.deepEqual(await getFreeQuota({
  env: { OPENROUTER_API_KEY: 'test-key' },
  fetchImpl: async () => Response.json({ data: { free_model_daily_requests: { used: 30, limit: 50 } } }),
}), { used: 30, limit: 50, remaining: 20 })
let decisionBody = null
const decisionResult = await askDecisions({
  model: 'test/decider', state: 'state', questions: { ok: { type: 'noul' } },
  env: { OPENROUTER_API_KEY: 'test-key' },
  fetchImpl: async (url, init) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/decisions')
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer test-key')
    decisionBody = JSON.parse(init.body)
    return Response.json({ model: 'test/decider', answers: { ok: { type: 'noul', noul: 0.9 } } })
  },
})
assert.deepEqual(decisionBody, { model: 'test/decider', state: 'state', questions: { ok: { type: 'noul' } } })
assert.equal(decisionResult.answers.ok.noul, 0.9)
await assert.rejects(() => askDecisions({ model: 'm', state: 's', questions: {}, env: {} }), /not configured/)

const reviewSource = '# Original Title\n\nArticle body.\n\n<!-- titles: Original Title | Better Title | Third Title -->'
const parsedTitles = parseTitleCandidates(reviewSource)
assert.deepEqual(parsedTitles.titles, ['Original Title', 'Better Title', 'Third Title'])
assert.ok(!parsedTitles.content.includes('<!--'))
const reviewQuestions = buildReviewQuestions({ titles: parsedTitles.titles, keyword: 'AI tools' })
assert.equal(reviewQuestions.title_pick.type, 'choice')
assert.equal(reviewQuestions.topic_fit.type, 'noul')
assert.equal(reviewQuestions.intent_satisfaction.type, 'noul')
assert.ok(Array.isArray(reviewQuestions.original_value.criteria))
assert.ok(Array.isArray(reviewQuestions.commercial_intent.criteria))
const parsedReview = parseReviewAnswers({
  title_pick: { type: 'choice', choice: 't2' },
  invented_claims: { type: 'noul', noul: 0.12345 },
  topic_fit: { type: 'noul', noul: 0.98765 },
  intent_satisfaction: { type: 'noul', noul: 0.87654 },
  original_value: { type: 'score', score: 1.234 },
  offer_fit: { type: 'choice', choice: 'ai-book' },
  commercial_intent: { type: 'score', score: 1.234 },
}, { titles: parsedTitles.titles })
assert.deepEqual(parsedReview, { title: 'Better Title', inventedRisk: 0.123, topicFit: 0.988, intentSatisfaction: 0.877, originalValue: 1.23, offer: 'ai-book', commercialIntent: 1.23 })
const reviewedContent = applyReview('# Original Title\n\nBody.\n<!-- offer: prompt-book -->', parsedReview)
assert.ok(reviewedContent.startsWith('# Better Title'))
assert.ok(reviewedContent.includes('<!-- offer: ai-book -->'))
assert.ok(!reviewedContent.includes('prompt-book'))
assert.ok(!applyReview('# Title\n\nBody', { offer: 'none' }).includes('offer:'))
// 标题里带 $& 不能被 String.replace 当成「整个匹配」展开
assert.ok(applyReview('# Old Title\n\nBody', { title: 'Save $& win' }).startsWith('# Save $& win'))

let reviewCalls = 0
const reviewed = await reviewArticle({
  keyword: 'AI tools', content: parsedTitles.content, titles: parsedTitles.titles, userContent: 'Source facts', research: 'Tavily grounded fact',
}, {
  env: { OPENROUTER_API_KEY: 'test-key' },
  fetchImpl: async (url, init) => {
    if (url.endsWith('/key')) return Response.json({ data: { free_model_daily_requests: { remaining: 40, limit: 50 } } })
    assert.equal(url, 'https://openrouter.ai/api/v1/decisions')
    reviewCalls++
    assert.equal(JSON.parse(init.body).questions.title_pick.type, 'choice')
    assert.ok(JSON.parse(JSON.parse(init.body).state).sourceMaterial.includes('Tavily grounded fact'))
    return Response.json({ answers: {
      title_pick: { type: 'choice', choice: 't2' },
      invented_claims: { type: 'noul', noul: 0.1 },
      topic_fit: { type: 'noul', noul: 0.95 },
      intent_satisfaction: { type: 'noul', noul: 0.9 },
      original_value: { type: 'score', score: 1.5 },
      offer_fit: { type: 'choice', choice: 'none' },
      commercial_intent: { type: 'score', score: 1 },
    } })
  },
})
assert.equal(reviewCalls, 1)
assert.equal(reviewed.title, 'Better Title')
assert.equal(reviewed.topicFit, 0.95)
assert.equal(reviewed.intentSatisfaction, 0.9)
assert.equal(reviewed.originalValue, 1.5)
assert.equal(reviewed.offer, 'none')
const quotaSkipped = await reviewArticle({ keyword: 'AI tools', content: '# Title\n\nBody' }, {
  env: { OPENROUTER_API_KEY: 'test-key' },
  fetchImpl: async () => Response.json({ data: { free_model_daily_requests: { remaining: 15, limit: 50 } } }),
})
assert.equal(quotaSkipped.skipped, 'quota-reserve')
const originalWarn3 = console.warn
console.warn = () => {}
try {
  const failedReview = await reviewArticle({ keyword: 'AI tools', content: '# Title\n\nBody' }, {
    env: { OPENROUTER_API_KEY: 'test-key' },
    fetchImpl: async url => url.endsWith('/key')
      ? Response.json({ data: { free_model_daily_requests: { remaining: 40, limit: 50 } } })
      : Response.json({}, { status: 500 }),
  })
  assert.equal(failedReview.skipped, 'error')
} finally {
  console.warn = originalWarn3
}

// 13) 每日决策题：确定性、唯一最优解、答案归一化、每日两模型与 Redis 历史
const {
  SQUARE_NAMES, generatePuzzle, loadPuzzle, loadRecentPuzzles, normalizeModelAnswer,
  rankMoves, runDailyPuzzle, savePuzzle, todayUtc, winner,
} = await import('../src/lib/decisionPuzzle.js')
assert.equal(todayUtc(new Date('2026-12-18T15:00:00.000Z')), '2026-12-18')
assert.equal(winner(['X', 'X', 'X', null, 'O', 'O', null, null, null]), 'X')
assert.equal(winner(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), 'draw')
for (const date of ['2026-12-18', '2026-12-19', '2026-12-20']) {
  const puzzle = generatePuzzle(date)
  assert.deepEqual(generatePuzzle(date), puzzle)
  const ranked = rankMoves(puzzle.board)
  assert.equal(ranked[0].index, puzzle.best)
  assert.ok(ranked[0].score > ranked[1].score)
  assert.deepEqual(puzzle.options, puzzle.options.slice().sort((a, b) => a - b)) // 不按答案质量排序，避免向模型泄题
  assert.equal(puzzle.board.filter(cell => !cell).length, puzzle.options.length)
  const normalized = normalizeModelAnswer({
    type: 'choice', choice: SQUARE_NAMES[puzzle.best], confidence: 0.98765,
    probabilities: { [SQUARE_NAMES[puzzle.best]]: 0.98765 },
  }, puzzle)
  assert.equal(normalized.correct, true)
  assert.equal(normalized.confidence, 0.9877)
  const occupied = puzzle.board.findIndex(Boolean)
  assert.equal(normalizeModelAnswer({ type: 'choice', choice: SQUARE_NAMES[occupied] }, puzzle), null)
}
const puzzle = generatePuzzle('2026-12-18')
let puzzleDecisionCalls = 0
const daily = await runDailyPuzzle('2026-12-18', {
  env: { OPENROUTER_API_KEY: 'test-key' }, models: ['test/model-a', 'test/model-b'], reserve: 20,
  fetchImpl: async (url, init) => {
    if (url.endsWith('/key')) return Response.json({ data: { free_model_daily_requests: { remaining: 40, limit: 50 } } })
    puzzleDecisionCalls++
    const body = JSON.parse(init.body)
    const choice = body.model === 'test/model-a' ? puzzle.best : puzzle.options.find(index => index !== puzzle.best)
    return Response.json({ answers: { best_move: {
      type: 'choice', choice: SQUARE_NAMES[choice], confidence: 0.9,
      probabilities: { [SQUARE_NAMES[choice]]: 0.9 },
    } } })
  },
})
assert.equal(puzzleDecisionCalls, 2)
assert.deepEqual(daily.models.map(model => model.correct), [true, false])
const puzzleQuotaSkipped = await runDailyPuzzle('2026-12-18', {
  env: { OPENROUTER_API_KEY: 'test-key' },
  fetchImpl: async () => Response.json({ data: { free_model_daily_requests: { remaining: 20, limit: 50 } } }),
})
assert.equal(puzzleQuotaSkipped.skipped, 'quota-reserve')
assert.equal(puzzleQuotaSkipped.models.length, 0)
const puzzleValues = new Map()
const puzzleRedis = {
  async set(key, value, options) { puzzleValues.set(key, { value, options }) },
  async get(key) { return puzzleValues.get(key)?.value ?? null },
  async mget(...keys) { return keys.map(key => puzzleValues.get(key)?.value ?? null) },
}
await savePuzzle(puzzleRedis, daily)
await savePuzzle(puzzleRedis, { ...daily, date: '2026-12-17' })
assert.equal(puzzleValues.get('decision:daily:2026-12-18').options.ex, 90 * 86400)
assert.equal((await loadPuzzle(puzzleRedis, '2026-12-18')).best, puzzle.best)
assert.deepEqual((await loadRecentPuzzles(puzzleRedis, '2026-12-18')).map(record => record.date), ['2026-12-18', '2026-12-17'])

// pSEO 工具库、出站返佣链接、文章内链/TOC 注入自检
const {
  TOOLS, TOOL_CATEGORIES, COMPARISONS, CATEGORY_SLUGS,
  getToolBySlug, getToolsByCategory, getAlternativesForTool, buildToolFaqs,
} = await import('../src/lib/toolsData.js')
assert.ok(TOOLS.length >= 60)
assert.equal(new Set(TOOLS.map(t => t.slug)).size, TOOLS.length)
for (const tool of TOOLS) {
  assert.ok(!/[\u4e00-\u9fff]/.test(tool.name + tool.tagline + tool.overview), `non-English tool copy: ${tool.slug}`)
  assert.ok(/^https:\/\//.test(tool.website))
  assert.ok(tool.categories.every(c => CATEGORY_SLUGS.includes(c)))
  assert.ok(tool.pros.length >= 3 && tool.cons.length >= 3 && tool.features.length >= 3)
  assert.equal(buildToolFaqs(tool).length, 3)
}
for (const slug of Object.keys(TOOL_CATEGORIES)) {
  assert.ok(getToolsByCategory(slug).length >= 5, `empty category ${slug}`)
  assert.ok(TOOL_CATEGORIES[slug].faqs.length >= 2)
}
assert.equal(new Set(COMPARISONS.map(c => c.slug)).size, COMPARISONS.length)
for (const c of COMPARISONS) {
  assert.ok(getToolBySlug(c.a) && getToolBySlug(c.b) && c.a !== c.b)
}
for (const t of getAlternativesForTool('chatgpt', 6)) assert.ok(t.slug !== 'chatgpt')

const { getToolOutbound, TOOL_AFFILIATE: TOOL_AFFILIATE_MAP } = await import('../src/lib/offers.js')
const plainOutbound = getToolOutbound(getToolBySlug('chatgpt'))
assert.equal(plainOutbound.url, 'https://chatgpt.com')
assert.equal(plainOutbound.isAffiliate, false)
assert.ok(!plainOutbound.rel.includes('sponsored'))
TOOL_AFFILIATE_MAP['ChatGPT'] = 'https://example.com/ref-chatgpt'
try {
  const affOutbound = getToolOutbound(getToolBySlug('chatgpt'))
  assert.equal(affOutbound.url, 'https://example.com/ref-chatgpt')
  assert.equal(affOutbound.isAffiliate, true)
  assert.ok(affOutbound.rel.includes('sponsored'))
} finally {
  delete TOOL_AFFILIATE_MAP['ChatGPT']
}

const { enhanceArticleHtml } = await import('../src/lib/articleSeo.js')
const sampleHtml = '<h1>Title</h1><p>People compare ChatGPT and Claude today.</p><h2>1. Intro &amp; Setup</h2><p>Use Cursor for code and <a href="/x">ChatGPT</a> or <code>ChatGPT</code>.</p><h2>2. Details</h2><p>More text here.</p><h2>3. Wrap up</h2><p>End.</p>'
const enhanced = enhanceArticleHtml(sampleHtml, { keyword: 'best AI tools ChatGPT' })
assert.equal(enhanced.toc.length, 3)
assert.ok(enhanced.html.includes('id="1-intro-setup"'))
assert.equal(enhanced.parts[0] + enhanced.parts[1], enhanced.html)
assert.ok(enhanced.parts[1].length > 0)
assert.ok(enhanced.html.includes('href="/tools/chatgpt"'))
assert.ok(enhanced.html.includes('href="/tools/cursor"'))
assert.ok(enhanced.html.includes('<a href="/x">ChatGPT</a>'))
assert.ok(enhanced.html.includes('<code>ChatGPT</code>'))
assert.ok(Array.isArray(enhanced.matchedTools) && enhanced.matchedTools.length > 0)

const { relatedDirectories } = await import('../src/lib/articleLinks.js')
assert.ok(relatedDirectories('unknown gibberish topic').some(d => d.href === '/tools' || d.href === '/compare'))

for (const name of storageEnvNames) {
  if (originalStorageEnv[name] === undefined) delete process.env[name]
  else process.env[name] = originalStorageEnv[name]
}

console.log('✅ seo self-check passed (budget / models / research / intent dedup / evidence / refresh / quality / images / decisions)')

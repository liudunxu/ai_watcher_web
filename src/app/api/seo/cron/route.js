import { NextResponse } from 'next/server'
import { supabase } from '../../../../lib/supabase'
import { redis } from '../../../../lib/redis'
import { generateAndSaveArticle } from '../../../../lib/seo/pipeline'
import { fetchTrendingTopics } from '../../../../lib/seo/trends'
import { fetchAutocompleteKeywords } from '../../../../lib/seo/sources'
import { buildDailyQueue, dailyNewsQuota, dailyWindowTarget } from '../../../../lib/seo/mix'
import { buildNewsCandidate, buildNewsMaterial, partitionPendingRows, pickAutocompleteSeeds } from '../../../../lib/seo/topics'
import { loadKeywordContexts, saveKeywordContexts } from '../../../../lib/seo/context'
import { canStartAnother } from '../../../../lib/seo/budget'
import { deduplicateQueue } from '../../../../lib/seo/intentDedup'
import { parseRefreshedKeywords, pickRefreshCandidate } from '../../../../lib/seo/refresh'
import { getAccountRunStats, getModelRunStats, getModelTiming, getOpenRouterApiKeys, resetRunState } from '../../../../lib/seo/generator'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// 每日生成篇数：默认 3，可用 SEO_DAILY_COUNT 覆盖（上限 5，防函数超时/费用失控）
const DAILY_COUNT = Math.min(Math.max(parseInt(process.env.SEO_DAILY_COUNT || '3', 10) || 3, 1), 5)
// 每日热点文章上限：默认 2 篇（上午 1 篇 + 下午预留 1 篇），其余用存量搜索意图关键词补齐（SEO_NEWS_PER_DAY 可调，0 = 关闭热点）
const parsedNewsPerDay = parseInt(process.env.SEO_NEWS_PER_DAY ?? '', 10)
const NEWS_PER_DAY = Number.isNaN(parsedNewsPerDay) ? 2 : Math.min(Math.max(parsedNewsPerDay, 0), DAILY_COUNT)
// 每日优先用证据包刷新一篇商业旧文；SEO_REFRESH_PER_DAY=0 可关闭，更新复用原 URL。
const parsedRefreshPerDay = parseInt(process.env.SEO_REFRESH_PER_DAY ?? '', 10)
const REFRESH_PER_DAY = Number.isNaN(parsedRefreshPerDay) ? 1 : Math.min(Math.max(parsedRefreshPerDay, 0), 1)
// 失败补位：多取 1 个备用关键词，单篇失败时当天仍能补满篇数（失败的关键词保持 pending，明天自动重试）
const SPARE = 1
// 连续失败上限：免费模型整体不可用时及时止损，不白跑到底
const MAX_CONSECUTIVE_FAILURES = 2
// 时间预算上限：与本文件 maxDuration 一致；单篇耗时估算与收尾余量见 lib/seo/budget.js
const MAX_DURATION_MS = maxDuration * 1000
// 常青搜索意图词低于该余量时用 Google Autocomplete 真实联想词补给（优先高商业意图词）
const MIN_EVERGREEN_POOL = 40
const AUTOCOMPLETE_FETCH_LIMIT = 30

/**
 * 摘要会经 /api/health 对外暴露：错误信息截断并抹掉疑似密钥，避免泄露请求细节。
 */
function sanitizeError(msg) {
  return String(msg || 'unknown')
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .slice(0, 200)
}

/**
 * 把本次运行摘要写进 Redis（由 /api/health 的 lastCronSummary 暴露）。
 * 目的：没跑满篇数时，巡检不用翻 Vercel 日志就能看出是时间预算、连续失败还是关键词不够。
 */
async function saveSummary(summary) {
  try {
    await redis.set('seo:cron:lastsummary', JSON.stringify({ time: new Date().toISOString(), ...summary }))
  } catch (e) {
    console.warn('[SEO Cron] 写运行摘要失败(忽略):', e?.message)
  }
}

/**
 * 每日 SEO 文章自动生成（由 vercel.json 的 cron 触发）。
 *
 * 流程：抓热点/搜索词 → AI 与语义意图过滤 → 商业旧文证据刷新 + 新稿补位
 * → 证据包 → 正文生成与多维评审，合计最多 DAILY_COUNT 次发布/更新。
 * 成本与安全护栏：
 * - 仅当配置 CRON_SECRET 且请求携带正确 Bearer 才执行。
 * - 没配 LLM key 直接跳过，不产生费用；单篇失败换备用关键词补位，连续失败 2 次即停。
 * - 时间预算按本次实测单篇耗时自适应：跑满篇数就停，绝不跑到函数超时被强杀。
 * - 热搜仅作为「话题灵感」，生成原创内容，不复制来源正文。
 */
export async function GET(request) {
  // 先记录"被调用"时间（鉴权前），用于区分 Vercel 没调用 vs 调用了但鉴权失败
  try { await redis.set('seo:cron:lastattempt', new Date().toISOString()) } catch (e) { /* 忽略 */ }

  const secret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization')
  if (!secret || auth !== `Bearer ${secret}`) {
    try { await redis.set('seo:cron:lastresult', 'unauthorized') } catch (e) { /* 忽略 */ }
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  // 记录本次运行时间，便于巡检确认定时任务是否真的在跑
  try { await redis.set('seo:cron:lastrun', new Date().toISOString()); await redis.set('seo:cron:lastresult', 'authed') } catch (e) { /* 忽略 */ }

  if (getOpenRouterApiKeys().length === 0) {
    await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'no-llm-key' })
    return NextResponse.json({ success: true, skipped: 'no OPENROUTER_API_KEY / OPENROUTER_API_KEYS configured' })
  }

  const now = new Date().toISOString()
  const today = now.split('T')[0]

  // 并发锁：主 cron(07:00) 与各补位 cron(08:00/10:00/14:00/16:00/18:00) 或手动触发撞车时只跑一个，
  // 避免重复消耗关键词/免费模型额度。Redis 故障时放行，保持原有可用性。
  try {
    const locked = await redis.set('seo:cron:lock', now, { nx: true, ex: maxDuration + 20 })
    if (!locked) {
      await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'already-running' })
      return NextResponse.json({ success: true, skipped: 'another cron run in progress' })
    }
  } catch (e) { /* 忽略锁错误，继续生成 */ }

  try {
    // 热实例会复用模块状态：每次运行先清零，否则摘要里的模型统计/计时会带上上一次请求的数据
    resetRunState()
    // 0) 每日目标按「今天(UTC)已发布/更新」扣减；默认上午最多完成 2 次，给下午突发热点预留 1 次。
    // 单篇含重试约 2 分钟，300s 内常只落 2 篇，后续补位 cron 负责补齐。
    const { count: doneToday, error: doneCountError } = await supabase
      .from('seo_articles')
      .select('article_id', { count: 'exact', head: true })
      .gte('generated_at', `${today}T00:00:00.000Z`)
    // 计数失败不能按 0 处理：会把「今天已发满」误判成「还没发」，导致超额发布
    if (doneCountError) {
      await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'db-error', error: sanitizeError(doneCountError.message) })
      return NextResponse.json({ success: false, error: doneCountError.message }, { status: 500 })
    }
    const windowTarget = dailyWindowTarget({ dailyCount: DAILY_COUNT, newsPerDay: NEWS_PER_DAY, hour: new Date(now).getUTCHours() })
    const remaining = windowTarget - (doneToday || 0)
    if (remaining <= 0) {
      const reason = (doneToday || 0) >= DAILY_COUNT ? 'daily-target-met' : 'window-target-met'
      await saveSummary({ target: DAILY_COUNT, windowTarget, generated: 0, skipped: reason, doneToday, dailyTotal: doneToday })
      return NextResponse.json({ success: true, skipped: reason, doneToday, windowTarget })
    }

    // 每日旧文刷新配额：优先最久未更新的商业意图文章，Redis 记录防止补位 cron 重复刷新多篇。
    const refreshRedisKey = `seo:cron:refresh:${today}`
    let refreshedKeywords = []
    let refreshCandidate = null
    let refreshError = null
    if (REFRESH_PER_DAY > 0) {
      try {
        refreshedKeywords = parseRefreshedKeywords(await redis.get(refreshRedisKey))
      } catch (error) {
        refreshError = sanitizeError(error?.message)
      }
      const { data: oldArticles, error: oldArticlesError } = await supabase
        .from('seo_articles')
        .select('keyword,generated_at')
        .lt('generated_at', `${today}T00:00:00.000Z`)
        .order('generated_at', { ascending: true })
        .limit(50)
      if (oldArticlesError) {
        refreshError = sanitizeError(oldArticlesError.message)
        console.warn('[SEO Cron] 旧文刷新候选读取失败，继续生成新文:', oldArticlesError.message)
      } else if (refreshedKeywords.length < REFRESH_PER_DAY) {
        refreshCandidate = pickRefreshCandidate(oldArticles || [], { refreshedKeywords, today })
      }
    }

    // 1) 每日热点配额：热点最多 NEWS_PER_DAY 篇，其余用存量搜索意图关键词补齐。
    // 按「今天已发布的热点篇数」扣减，主跑 + 补位合计不超上限。
    const { count: newsDoneToday, error: newsCountError } = await supabase
      .from('seo_keywords')
      .select('keyword', { count: 'exact', head: true })
      .eq('category', 'AI热点')
      .eq('status', 'done')
      .gte('generated_at', `${today}T00:00:00.000Z`)
    // 热点计数失败同样不能按 0 处理（会超额发热点），直接跳过本次运行，下一档 cron 重试
    if (newsCountError) {
      await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'db-error', error: sanitizeError(newsCountError.message), dailyTotal: doneToday || 0 })
      return NextResponse.json({ success: false, error: newsCountError.message }, { status: 500 })
    }
    const newsQuota = dailyNewsQuota({ perDay: NEWS_PER_DAY, doneToday: newsDoneToday || 0, remaining, hour: new Date(now).getUTCHours() })

    // 发现与清洗也计入 300s 总预算：放在计时起点之前取时间，后面统一用同一个 startedAt。
    const startedAt = Date.now()
    let addedTrends = 0
    let addedKeywords = 0
    let trendDiag = ''

    // 2) 取存量 pending 与已有关键词（含 done，防重复选题）；过滤/补水前先看池子结构。
    const [{ data: existing, error: existingError }, { data: pendingRows, error: pendingError }, { count: pendingCount }] = await Promise.all([
      supabase.from('seo_keywords').select('keyword,status'),
      supabase.from('seo_keywords').select('keyword,category,created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(500),
      supabase.from('seo_keywords').select('keyword', { count: 'exact', head: true }).eq('status', 'pending'),
    ])
    if (existingError || pendingError) {
      const dbError = existingError || pendingError
      await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'db-error', error: sanitizeError(dbError.message), dailyTotal: doneToday || 0 })
      return NextResponse.json({ success: false, error: dbError.message }, { status: 500 })
    }

    const existingRows = existing || []
    const existingLower = new Set(existingRows.map(k => String(k.keyword || '').toLowerCase()).filter(Boolean))
    const hotKeywords = (pendingRows || []).filter(r => r.category === 'AI热点').map(r => r.keyword)
    const contexts = await loadKeywordContexts(hotKeywords)
    const initialPartition = partitionPendingRows(pendingRows || [], { contexts, now: Date.now() })
    const skippedPending = initialPartition.skipped
    let hotCandidates = initialPartition.hot.map(({ userContent, targetQuery, keyword, heat, trendScore }) => ({ keyword, targetQuery, userContent, heat, trendScore }))
    let evergreenPool = initialPartition.evergreen.map(({ keyword }) => ({ keyword }))
    const hotPoolKeys = new Set(hotCandidates.map(c => c.keyword.toLowerCase()))

    // 3) 热点候选：只入队「干净的英文搜索短语」作为 keyword，原始标题/来源上下文另存 Redis（14 天）供重试还原。
    try {
      const trends = newsQuota > 0 ? await fetchTrendingTopics({ limit: 24, priorityGroups: ['Google Trends', 'Google News'] }) : []
      if (!newsQuota) trendDiag = NEWS_PER_DAY === 0 ? '已关闭热点选题' : '今日热点配额已用完'
      else if (trends.length) {
        const seenCandidate = new Set()
        const freshCandidates = []
        for (const t of trends) {
          const c = buildNewsCandidate(t)
          if (!c) continue
          const key = c.keyword.toLowerCase()
          if (seenCandidate.has(key) || existingLower.has(key)) continue
          seenCandidate.add(key)
          freshCandidates.push(c)
        }
        // 落库热点数不超过本轮配额，避免旧闻与近似重复标题在 pending 里堆积
        const freshToStore = freshCandidates.slice(0, newsQuota)
        await saveKeywordContexts(freshToStore)
        if (freshToStore.length) {
          const { error: insErr } = await supabase.from('seo_keywords').upsert(
            freshToStore.map(t => ({
              keyword: t.keyword,
              category: 'AI热点',
              status: 'pending',
              scheduled_date: today,
              created_at: now,
              updated_at: now,
            })),
            { onConflict: 'keyword', ignoreDuplicates: true }
          )
          if (!insErr) addedTrends = freshToStore.length
          else trendDiag = `insert失败: ${sanitizeError(insErr.message)}`
        }
        for (const c of freshCandidates) {
          const key = c.keyword.toLowerCase()
          if (hotPoolKeys.has(key)) continue
          hotPoolKeys.add(key)
          hotCandidates.push({ keyword: c.keyword, targetQuery: c.targetQuery, userContent: buildNewsMaterial(c), heat: c.heat, trendScore: c.trendScore })
        }
        trendDiag = `热点源${trends.length}条→合规英文选题${freshCandidates.length}个，新入队${addedTrends}个`
      } else {
        trendDiag = '未抓到相关AI新闻'
      }
    } catch (e) {
      console.warn('[SEO Cron] 新闻发现失败(忽略):', e?.message)
      trendDiag = `异常: ${e?.message}`
    }

    // 4) 常青搜索词池不足时，用 Google Autocomplete 真实用户联想词补给（对比/价格/替代/教程意图）。
    if (evergreenPool.length < MIN_EVERGREEN_POOL) {
      try {
        const suggestions = await fetchAutocompleteKeywords({ seeds: pickAutocompleteSeeds(8), limit: AUTOCOMPLETE_FETCH_LIMIT })
        const evergreenKeys = new Set(evergreenPool.map(p => p.keyword.toLowerCase()))
        const toAdd = suggestions.filter(s => {
          const key = s.keyword.toLowerCase()
          if (existingLower.has(key) || evergreenKeys.has(key)) return false
          existingLower.add(key)
          evergreenKeys.add(key)
          return true
        }).slice(0, AUTOCOMPLETE_FETCH_LIMIT)
        if (toAdd.length) {
          const { error: kwInsErr } = await supabase.from('seo_keywords').upsert(
            toAdd.map(s => ({
              keyword: s.keyword,
              category: 'AI搜索意图',
              status: 'pending',
              scheduled_date: today,
              created_at: now,
              updated_at: now,
            })),
            { onConflict: 'keyword', ignoreDuplicates: true }
          )
          if (!kwInsErr) {
            addedKeywords = toAdd.length
            evergreenPool = [...toAdd.map(s => ({ keyword: s.keyword })), ...evergreenPool]
          }
        }
      } catch (e) {
        console.warn('[SEO Cron] Autocomplete 补给失败(忽略):', e?.message)
      }
    }
    trendDiag = `${trendDiag}；可用常青词${evergreenPool.length}个（新补${addedKeywords}个），过滤无效/陈旧/无上下文pending ${skippedPending}个`
    const trendPicks = hotCandidates.slice(0, 3).map(item => ({ keyword: item.keyword, heat: item.heat || '', score: item.trendScore || 0 }))

    // 热点严格受 newsQuota 截断（旧 pending 热点同样计入配额，不再从普通 pending 通道绕过）；常青词按意图分排序。
    const baseQueue = buildDailyQueue({ newsCandidates: hotCandidates, pending: evergreenPool, newsQuota, remaining, spare: SPARE })
    const dedup = await deduplicateQueue(baseQueue, existingRows.filter(row => ['done', 'pending'].includes(row.status)).map(row => row.keyword))
    const queue = refreshCandidate ? [{ ...refreshCandidate, refresh: true }, ...dedup.queue] : dedup.queue
    const dedupSummary = {
      status: dedup.status,
      skipped: dedup.skipped.length,
      complementary: dedup.decisions.filter(item => item.decision === 'complementary').length,
      duplicates: dedup.skipped.map(item => ({ keyword: item.keyword, canonicalKeyword: item.canonicalKeyword })),
      error: dedup.error,
    }
    for (const duplicate of dedup.skipped) {
      const { error } = await supabase
        .from('seo_keywords')
        .update({ status: 'skipped', updated_at: new Date().toISOString() })
        .eq('keyword', duplicate.keyword)
      if (error) console.error('[SEO Cron] 重复意图关键词标记 skipped 失败:', error.message)
    }
    const pendingTotal = pendingCount

    if (queue.length === 0) {
      const reason = baseQueue.length ? 'duplicate-intent' : 'no-pending-keywords'
      await saveSummary({ target: DAILY_COUNT, windowTarget, generated: 0, skipped: reason, pendingTotal: pendingTotal ?? 0, pendingUsable: evergreenPool.length, dailyTotal: doneToday || 0, addedTrends, addedKeywords, dedup: dedupSummary })
      return NextResponse.json({ success: true, skipped: reason, addedTrends, addedKeywords, dedup: dedupSummary })
    }
    const results = []
    const durations = [] // 本次已跑完篇目（含失败）的单篇耗时，用于估算还能不能开新篇
    let skipped = null
    let consecutiveFailures = 0

    for (const row of queue) {
      if (results.filter(r => r.success).length >= remaining) break
      if (!canStartAnother({ elapsedMs: Date.now() - startedAt, durations, maxDurationMs: MAX_DURATION_MS })) {
        console.warn('[SEO Cron] 剩余时间不够再跑一篇，剩余关键词留到明天')
        skipped = 'time-budget'
        break
      }
      const t0 = Date.now()
      try {
        console.log('[SEO Cron] 开始生成:', row.keyword)
        // 把函数剩余时间传下去：免费尝试预算随之收敛，时间不够就直接走付费兜底并跳过评审，避免被平台强杀
        const remainingMs = MAX_DURATION_MS - (Date.now() - startedAt) - 30_000
        const result = await generateAndSaveArticle({
          keyword: row.keyword,
          userContent: row.userContent,
          targetQuery: row.targetQuery,
          remainingMs,
          refresh: row.refresh,
          intentAngle: row.intentAngle,
          canonicalKeyword: row.canonicalKeyword,
        })
        console.log('[SEO Cron] 生成完成:', result.pagePath)
        if (row.refresh) {
          refreshedKeywords = [...new Set([...refreshedKeywords, row.keyword])]
          try {
            await redis.set(refreshRedisKey, JSON.stringify(refreshedKeywords), { ex: 4 * 86400 })
          } catch (error) {
            refreshError = sanitizeError(error?.message)
            console.warn('[SEO Cron] 旧文刷新记录保存失败(忽略):', error?.message)
          }
        }
        results.push(result)
        durations.push(Date.now() - t0)
        consecutiveFailures = 0
      } catch (e) {
        console.error('[SEO Cron] 生成失败:', row.keyword, e?.message)
        if (e?.code === 'off-topic') {
          const { error: skipError } = await supabase
            .from('seo_keywords')
            .update({ status: 'skipped', updated_at: new Date().toISOString() })
            .eq('keyword', row.keyword)
          if (skipError) console.error('[SEO Cron] 离题关键词标记 skipped 失败:', skipError.message)
        }
        results.push({ success: false, keyword: row.keyword, error: e?.message, code: e?.code })
        // 失败篇目同样计入耗时估算：只按成功篇目估算会偏小，护栏会在剩余时间不够时再放行一篇，函数被强杀
        durations.push(Date.now() - t0)
        consecutiveFailures++
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          console.warn('[SEO Cron] 连续失败达上限，停止本次运行')
          skipped = 'consecutive-failures'
          break
        }
      }
    }

    const generated = results.filter(r => r.success).length
    if (!skipped && generated < remaining) skipped = 'keywords-exhausted'

    // 配图去向：全回落 picsum 时能直接看出是「未配置凭证」还是「生图/上传报错」，不用翻 Vercel 日志
    const images = results.reduce((acc, r) => {
      if (!r.images) return acc
      acc.generated += r.images.generated || 0
      acc.fallback += r.images.fallback || 0
      for (const reason of r.images.errors || []) {
        const clean = sanitizeError(reason)
        if (acc.errors.length < 5 && !acc.errors.includes(clean)) acc.errors.push(clean)
      }
      return acc
    }, { generated: 0, fallback: 0, errors: [] })

    // 模型失败原因对外暴露前同样脱敏
    const modelStats = getModelRunStats()
    for (const m of Object.keys(modelStats.err)) modelStats.err[m] = sanitizeError(modelStats.err[m])

    await saveSummary({
      target: DAILY_COUNT,
      windowTarget,
      generated,
      attempted: results.length,
      skipped,
      doneBefore: doneToday || 0,
      dailyTotal: (doneToday || 0) + generated,
      pendingTotal: pendingTotal ?? null,
      pendingUsable: evergreenPool.length,
      addedTrends,
      addedKeywords,
      trendDiag,
      trendPicks,
      newsPerDay: NEWS_PER_DAY,
      newsDoneToday: newsDoneToday || 0,
      newsQuota,
      durationMs: Date.now() - startedAt,
      // 内容不可发布（截断/碎片）的篇数：关键词仍是 pending，下一档 cron 会重试
      thinContent: results.filter(r => r.code === 'thin-content').length,
      qualityRejected: results.filter(r => ['quality-rejected', 'invented-claims', 'off-topic'].includes(r.code)).length,
      offTopic: results.filter(r => r.code === 'off-topic').length,
      dedup: dedupSummary,
      refresh: { target: REFRESH_PER_DAY, candidate: refreshCandidate?.keyword || null, completed: refreshedKeywords.length, error: refreshError },
      images,
      results: results.map(r => ({
        keyword: r.keyword,
        ok: !!r.success,
        pagePath: r.pagePath,
        review: r.review,
        refresh: r.refresh,
        evidence: r.evidence,
        code: r.code,
        error: r.success ? undefined : sanitizeError(r.error),
      })),
      models: modelStats,
      timing: getModelTiming(),
      accounts: getAccountRunStats(),
      preferredModel: process.env.OPENROUTER_MODEL || null,
    })

    return NextResponse.json({ success: generated > 0, generated, target: remaining, windowTarget, dailyTarget: DAILY_COUNT, dailyTotal: (doneToday || 0) + generated, addedTrends, trendDiag, newsQuota, skipped, dedup: dedupSummary, refresh: { target: REFRESH_PER_DAY, completed: refreshedKeywords.length }, results })
  } catch (error) {
    console.error('[SEO Cron] 生成失败:', error)
    await saveSummary({ target: DAILY_COUNT, generated: 0, skipped: 'exception', error: sanitizeError(error?.message) })
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

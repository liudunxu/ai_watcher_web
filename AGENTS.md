# 项目规范

> 所有 AI coding agent（OpenCode / Claude Code / Codex 等）的**单一事实来源**。
> CLAUDE.md 通过 `@AGENTS.md` 引用本文件，只维护这一份，勿在两处重复写规则。

## 项目概述
Next.js 14 + Tailwind CSS 的**英文 AI 站「AIWatcher」**（repo: `ai_watcher_web`）。
**网址**: https://www.zkwatcher.top

面向 Google/Bing 海外高 CPC 流量：AI 资讯（每日自动生成）、AI 工具目录/提示词/对比/绘画/周报、AI 财经、AI 互动游戏。
已从中文转型英文（固定 `locale=en`，无 locale 中间件、根布局不调用 `cookies()`，保证页面可走静态/ISR 边缘缓存）。**勿新增**玄学命理/娱乐/生活工具类页面；中文时代渠道（百度联盟/微信群/知识星球）代码保留但不再投入。

## 技术栈
Next.js 14 (App Router) · Tailwind CSS 3.4 · Supabase · Upstash Redis · OpenRouter（免费模型）· Resend（周报，待配 key）· Vercel

## 目录结构
```
src/
├── app/
│   ├── page.js            # 首页
│   ├── nav/               # 导航页（所有页面入口）
│   ├── ai/ prompt/ ai-compare/ draw-prompts/ prompt-generator/ weekly-report/ maic/ llm-leaderboard/
│   ├── ai-quiz/ turing-test/ ai-tictactoe/ ai-decision/   # AI 互动
│   ├── stock/ guru/       # AI 财经
│   ├── nvidia/ alibaba/ harness/ claude-code-leak/ news/openclaw/ github-rank/  # AI 资讯
│   ├── chinese-ai/ free-ai-tools/ ai-art-tools/ ai-coding-tools/ ai-assistants/
│   │   ai-voice-tools/ ai-video-tools/ ai-productivity-tools/ ai-search-tools/  # 9 个 SEO 目录页（数据取自 lib/toolsData.js）
│   ├── tools/ tools/[slug]/ compare/ compare/[slug]/ alternatives/ alternatives/[slug]/  # pSEO 工具评测、两两对比、替代品落地页（SSG）
│   ├── article/[keyword]/ # SEO 文章（ISR，isIndexableArticle 决定 noindex）· articles/ # 全部可收录文章归档
│   ├── seo/               # 文章管理后台（noindex，含社媒文案按需生成）
│   ├── about/ contact/ features/ privacy/ terms/ share/  # 静态页
│   ├── feed.xml/ sitemap.js robots.txt       # RSS / SEO
│   └── api/               # news/ seo/ stock/ subscribe/ newsletter/ health/ og-image
├── components/            # SiteHeader/ SiteFooter/ RelatedTools/ Ads/ SubscribeForm/ ShareButtons 等
└── lib/                   # supabase/ redis/ i18n/ offers/ monetization/ track/ newsletter/ indexnow/ github/
                           # toolsData（81 个工具+40 组对比统一数据层）/ articleSeo（正文 H2 锚点/TOC/内链注入）/ articleLinks/
                           # decision/ decisionPuzzle（决策模型）· seo/（auth/budget/generator/pipeline/review/evidence/intentDedup/refresh/trends/sources/research/telemetry）· wechat/（遗留）
```

## 开发规范
- **新增/删除页面必须同步更新 `/nav`**（及首页/页头页脚/relatedTools/sitemap）。
- 组件 PascalCase，放 `src/components/`；页面用 Tailwind。
- **改完自动 git commit**（`feat/fix/refactor/docs/perf:` 前缀）。
- **push 前必须 `npm run build` 通过**。
- `NEXT_PUBLIC_*` 环境变量改动须**重新构建**（不是 redeploy）；纯服务端变量即时生效。
- `service_role` key 只放服务端环境变量，**绝不放前端/NEXT_PUBLIC**；密钥/.env.local 绝不提交。
- 依赖升级须 lint+check+build 全过；**勿升 Next 大版本、勿跑 `npm audit fix --force`**（破坏性升级）。
- `seo_keywords`/`seo_articles` 是生产数据：SQL 只用 `scripts/*.sql` 的追加/去重安全脚本，**禁止 DELETE/TRUNCATE**。

## 验证命令（改完必跑，全过才算完成）
- `npm run lint` — ESLint（next/core-web-vitals）
- `npm run check` — 离线自检：newsletter + SEO 引擎（时间预算/标题兜底/模型质量/多 Key/API 持久化/免费 API 解析/实时检索/返佣守卫），不联网不碰 DB
- `npm run build` — push 前必须通过
- CI（`.github/workflows/ci.yml`）在 push/PR 自动跑以上全部
- 新增非平凡逻辑：往对应 `scripts/*-selfcheck.js` 补断言（纯 node:assert，不引测试框架）
- 环境变量模板见 `.env.example`（本地复制为 `.env.local`）

## 本地开发与线上操作
- 本地：`npm install` → `npm run dev`；env 可全空（页面有降级），需要时复制 `.env.example` 为 `.env.local` 填值。
- 看线上状态（公开接口）：`curl https://www.zkwatcher.top/api/health` → supabase/redis 状态 + `lastCronSummary` / `lastNewsletter`。
- 手动触发 cron（**仅用户要求时**）：`curl -H "Authorization: Bearer $CRON_SECRET" https://www.zkwatcher.top/api/seo/cron`；安全——Redis 锁 + `daily-target-met` 自动跳过。newsletter 同理 `/api/newsletter?force=1`。
- **线上触发会写真实数据**（发文章/发邮件）：agent 默认只在本地跑 lint/check/build，不擅自操作生产。

## 内容引擎（/api/seo/cron）
- 每日 07:00 主跑 + 08:00 / 10:00 / 14:00 / 16:00 / 18:00 补位，合计**每日 3 次发布/更新**（`SEO_DAILY_COUNT` 可调）：默认先用证据包刷新 1 篇最旧商业文章（`SEO_REFRESH_PER_DAY=1`，0 = 关闭），其余发新稿；热点新稿默认最多 2 篇（`SEO_NEWS_PER_DAY=2`，0 = 关闭），**12:00 UTC 前窗口目标为 2 次，预留第 3 次给下午突发热点**，热点不足由常青词补位。刷新复用原 `article_id/page_path` 并计入当日目标；补位按「当日已发布/更新」扣减，Redis 并发锁防撞车，自适应时间预算（不超 300s 函数上限）。
- 免费选题源（全部免新 Key，单源失败自动跳过）：**Google Trends US 热搜 RSS**（真实搜索词，仅标题/关联新闻命中 AI 才保留，命中后优先首槽）+ **Google News RSS**（8 组实体/高意图英文查询）+ **Google Autocomplete 联想词**（对比/价格/替代/教程种子按小时轮转，常青池 <40 词时自动补 `AI搜索意图` 词，过滤 no-filter/破解/login/reddit/低 CPC 地区词）+ Hacker News（front_page + 48h 内 ≥30 分高热度 AI 故事）+ **Hugging Face 7 日热度模型**（去 GGUF/去审查重复版，关键词取模型名）+ **Product Hunt AI 新品** + GitHub + GDELT（标题过 AI 过滤）。中文媒体热榜（newsnow/36氪/财联社）与纯最新 arXiv 论文已退出默认热点池（中文整句标题曾原样进词库、论文标题搜索量极低）。按来源轮转取题，Google Trends 优先；组内按 `trendScore` 排序（搜索量、48h 时效、来源、商业意图、一手链接），健康摘要 `trendPicks` 暴露前三候选及热度。热点正文用 breaking-trend 模板（发生了什么/实际影响/已确认与未知/后续关注点），不写通用百科填充。Tavily Basic 复用 `TAVILY_API_KEY` 补实时来源（每次 1 credit，免费 1000/月；`keyword===targetQuery` 只搜一次）；`/github-rank` 用 GitHub Search API，`GITHUB_TOKEN` 可选。
- OpenRouter **动态选取当前可用免费模型，勿写死模型名**（免费模型会轮换下线）；按历史与本次成功次数及 H1/篇幅/结构质量分排序，成功且质量高的优先；单次调用 30s 预算内尽量多试，同一次运行里刚失败过的模型不重复试。免费模型全失败后走付费 failover：MiniMax Token Plan（`MINIMAX_API_KEY`，用其托管的 `DeepSeek-Flash`）→ DeepSeek 官方平台（`DEEPSEEK_API_KEY`，`deepseek-flash` = DeepSeek-V4.1-Flash），均为 OpenAI 兼容接口，未配置自动跳过；付费兜底请求显式关闭 thinking（`thinking.type=disabled` + `reasoning_effort=none`），防止推理 token 烧光 `max_tokens` 只回空 content。摘要里以 `提供方/模型` 计数。cron 会把函数剩余时间传给生成器：时间不够时免费尝试预算收敛到 0、评审跳过，避免被平台强杀。
- API 持久化：`seo/telemetry.js` 用 Redis 保存模型评分快照（7 天 TTL）和账号冷却（按错误类型自动过期）；Supabase `api_call_logs` 保存脱敏调用记录，调度读取近 7 天历史。存储失败自动降级，不存密钥、提示词或正文；首次启用执行 `scripts/api-call-logs.sql` 并配置 `SUPABASE_SERVICE_ROLE_KEY`，未配置时仅 Redis 生效。
- 多 Key：`OPENROUTER_API_KEY` 保留主 Key，可选 `OPENROUTER_API_KEYS` 配置额外已有 Key（逗号/空白分隔）；401/402、预算 403、OpenRouter 平台 429 自动换 Key并记录冷却，模型自身错误换模型；健康摘要 `accounts` 只暴露账号序号。
- 搜索型选题与上下文还原：`lib/seo/topics.js` 保证入 `seo_keywords` 的 `keyword` 绝不为中文或垃圾词——真实趋势/模型/产品用真实英文搜索短语（此时 `targetQuery` 同它），英文新闻用通顺干净英文标题作 `keyword`、抽出的实体/版本词作 `targetQuery`（抽不出留空走整句话题模板，严禁删虚词拼病句）；中文标题抽不出带版本号实体直接丢弃。原始标题/来源/摘要通过 `lib/seo/context.js` 存 Redis `seo:kwctx:*`（14 天 TTL，免改表）；存量 `AI热点` pending 只有带上下文且未超 7 天才进热点队列，普通 pending 非英文/坏词直接跳过（摘要 `pendingUsable` 看真实可用余量）。热点严格按「当日已发布热点 + 本次热点」受 `SEO_NEWS_PER_DAY` 配额截断，不再从普通 pending 通道绕过。提示词关键词密度上限为 2–4 次（严禁 5–8 次堆砌）。Tavily 意图检索沿用 `TAVILY_API_KEY`。
- **语义去重与证据驱动**：新稿队列先经 `seo/intentDedup.js` 用词法近邻缩小候选，再由模型判 `same_intent / complementary / distinct`；重复意图标 `skipped`，互补题材带差异化角度，模型失败降级原队列。写作前 `seo/evidence.js` 生成证据包（search_intent / claims+source_url+原文摘录 / unknowns / must_answer），`source_url` 必须真实出现在检索材料中，伪造 URL 自动剔除；辅助 Agent 失败或剩余时间 <45s 自动降级，不阻塞正文。通用小任务与正文共用免费优先 → MiniMax → DeepSeek 的调用顺序。
- 质量：首行 H1 标题 + 正文 600–900 词；低于 500 词视为偏短换模型重试。**截断（含 `finish_reason=length`，即使文本恰好停在完整句子；含正文任意位置没闭合的图片占位符）、低于 450 词（`SEO_MIN_PUBLISH_WORDS` 默认 450）、非英文正文（CJK>20）、带无链接 `[1]` 伪引用一律不发布**，关键词留 pending 重试；`thinContent` / `qualityRejected` 进摘要。生成前从 Tavily 拿到的检索摘要也传给评审作依据。
- 主题防线：`Sora / Runway / Cursor / Kling / Suno` 等歧义名称必须伴随第二个 AI 技术上下文，Google Trends 的 `relevant:true` 不再绕过消歧；生成前材料检查、评审 `topic_fit < 0.6`（code `off-topic`）与发布前正文检查三层拦截，离题关键词由 cron 标记 `skipped`，摘要单独看 `offTopic`。商业推荐标题仍用过去年份会被拒绝，提示词使用当前 UTC 年份。
- 商业意图词（`commercialKind`：vs / pricing / review / list）走专用模板：vs 对比表、pricing 价格表、**review 单品评测模板**（优缺点+适合谁+结论，不再套 4–6 选项清单）、list 清单；额外检索官网一手来源（`keyword official`），**禁止编造价格/套餐/数字**。返佣位走 `offer` 标记。
- 决策评审与发布管线：`seo/review.js` 评审标题、无来源具体数据风险、AI 主题相关性、搜索意图满足度、原创价值、商业意图与返佣位（Decisions 失败/额度不足走 MiniMax/DeepSeek 兜底评审，不阻塞）。**`inventedRisk >= 0.8`（`pipeline.js` `MAX_INVENTED_RISK`）直接拦截发布（code `invented-claims`）**，`intentSatisfaction < 0.55` 拦截空泛/偏题稿。配图前先完成评审与发布级校验以省生图额度；**同一 `keyword` 重生成与证据刷新均复用原 `article_id`/`page_path`**，避免换 URL 产生 404。发布即推 IndexNow + sitemap + SSR。
- 配图：按正文 `![alt](gen:N)` 占位符生成插画并上传 Supabase Storage 公开 bucket `article-images`（先执行 `scripts/article-images-bucket.sql`，上传需 `SUPABASE_SERVICE_ROLE_KEY`）。生图源顺序：Cloudflare Workers AI（`CF_ACCOUNT_ID`/`CF_API_TOKEN`，每日 1 万 Neurons 免费）→ MiniMax `image-01`（复用 `MINIMAX_API_KEY`，HTTP 200 但 `base_resp` 非 0 也算失败）→ picsum。MiniMax 返回的 CDN 图先下载再托管，**不热链外部图片**（模型写出的 Unsplash/Pexels 链接一律替换）。每个图位的去向与失败原因写进 cron 摘要 `images`（`generated` / `fallback` / `errors`，如 `minimax: Bucket not found` 或 `picsum: 未配置生图凭证`），全回落 picsum 时不用翻 Vercel 日志就能定位。
- 社媒文案（X/Reddit/HN）只在 `/seo` 后台按需生成 + 一键复制，**人工发布，不自动发帖**（防封号）。公开文章页**禁止挂载**中文管理工具条（重新生成/社媒文案/公众号同步等），管理操作统一走受鉴权保护的后台。
- 可观测性：`/api/health` 的 `lastCronSummary`（`dailyTotal` / `windowTarget` 当前时段目标 / `skipped` 原因（含 `window-target-met`）/ `pendingTotal` 原始余量 / `pendingUsable` 可用常青余量 / `addedKeywords` Autocomplete 补词数 / `qualityRejected` 评审拦截数 / `offTopic` 离题拦截数 / `dedup` 语义去重 / `refresh` 旧文刷新 / `trendPicks` 热点评分 / 每篇 `evidence` 状态与证据数 / 模型表现），巡检不用翻 Vercel 日志。

## 页面收录与 SEO 防线（改页面必守）
- **根 `getMetadata()` 不得写死 `canonical`/`hreflang`/`robots`**（曾把 `/ai`、`/maic` 等一堆页 canonical 到首页，并与 404 输出两条冲突 robots）；子页在自身 `metadata.alternates.canonical` 声明自引用 canonical。
- 文章不存在必须 `notFound()`（HTTP 404），禁止 200 +「Article not found」软 404；`getArticleById` 遇非 PGRST116 数据库故障抛错走 500，不把 DB 抖动伪装成 404。
- 存量文章收录统一由 `lib/articleQuality.js` 的 `isIndexableArticle` 判定（正文 <300 词、残留/未闭合 `gen:` 占位符、中文标题/正文 CJK>40、非 AI 主题、商业推荐标题使用过去年份、无链接 `[1]` 伪引用 -> `noindex, follow` 并移出 sitemap/RSS/首页与相关文章内链）。`/articles` 为全量可收录文章归档，新增文章/页面同步 `/nav`、首页、页头页脚、`RelatedTools`、`sitemap`。
- sitemap 静态页不写 `lastModified`（禁止每次请求填 `now`）；只有真实文章 `generated_at` 进 `lastmod`。`hk-predict`/`us-predict` 与主预测页表单高度重复，已设 `noindex, follow` 并移出 sitemap。
- 结构化数据禁止假评分/假 `sameAs`：logo 用真实存在的 `/logo.png`，`JsonLd` 转义 `<`；财经页保留英文「not investment advice」免责声明。
- **pSEO 与 FAQ 规范**：`/tools`、`/compare`、`/alternatives` 及其 `[slug]` 动态页统一由 `lib/toolsData.js` 供数并走 SSG（`generateStaticParams` + `dynamicParams = false` + `revalidate = 86400`，不进 DB）；改工具名/价格/组合改这一份数据并同步自检。**任何 `FAQSchema` / `FAQPage` JSON-LD 的问题与答案必须在页面上可见渲染**（目录页和工具/对比页共用同一份 `faqs` 数据源；禁止只输出不可见 FAQ JSON-LD），禁止伪造 `aggregateRating` 或硬编码不存在的 `og-image.png`。
- **工具证据刷新 Agent**：`npm run refresh:tools` 默认 dry-run 首批 10 个工具，`--slugs=chatgpt,claude` 指定工具，`--write` 才写 `lib/toolVerification.js`。`seo/toolRefresh.js` 用 Tavily 限定官网域名并读取官网正文/文本，模型返回字段级 claims；`source_url` 必须是可信官方域名，`evidence` 必须是官网文本的连续原文摘录，地区页、用户页和 Gemini API 定价等错配来源硬过滤。通过后才合并进 `toolsData.js`，失败保留原值。工具/对比页用 `VerificationNote` 展示 `lastVerified` 与官方来源。需 `TAVILY_API_KEY` + 任一模型 Key（免费 OpenRouter 或 MiniMax/DeepSeek），写后必须审查 diff + `npm run check` + `npm run build`。
- **出站返佣链接**：工具卡片/详情页外部 CTA 统一走 `lib/offers.js` 的 `getToolOutbound(tool)`（自动查 `TOOL_AFFILIATE` 并按 affiliate 与否输出正确的 `rel="sponsored"` / `rel`），未配返佣时回落官网；卡片主链接内链到 `/tools/[slug]` 详情页聚拢权重。文章正文由 `lib/articleSeo.js` 注入 H2 `id` + 顶部 TOC + 正文首现工具内链（限 `/tools/<slug>`，跳过 `<a>`/标题/代码块），改注入逻辑须补 `scripts/seo-selfcheck.js` 断言。
- **缓存与速度防线**：根布局与公共页不得重新引入 `cookies()`/`headers()` 或 locale cookie middleware（会把全站打成 `no-store` 动态 SSR，`x-vercel-cache: MISS`）；读公开文章统一走 `lib/article.js` 的 `unstable_cache`（1 小时 TTL + tag `seo-articles`），归档/sitemap/RSS/相关推荐只读瘦身缓存列表，禁止每请求拉 100–500 篇全文；`generateMetadata` 用 `firstMarkdownImage` 直提首图，不再渲染两遍 HTML；`pipeline.js` 发布成功会 `revalidateTag('seo-articles')` + `revalidatePath` 主动刷新缓存。`/articles` 为全量单页归档（不依赖 `searchParams` 以保持 ISR 缓存）。

## 自动化（Vercel Cron，见 vercel.json）
- `/api/health` 每日 06:00 UTC：云服务保活 + 报告 `lastCronRun` / `lastCronSummary` / `lastNewsletter`
- `/api/seo/cron` 每日 07:00 / 08:00 / 10:00 / 14:00 / 16:00 / 18:00 UTC：见上节（跑满当前时段或当日目标后自动跳过，几乎零成本）
- `/api/newsletter` 每周一 09:00 UTC：近 7 天文章摘要发订阅者（Resend，未配 key 自动跳过）
- `/api/decision/daily` 每日 06:30 UTC（在文章生成前运行）：生成一道唯一最优解井字棋题，两个免费决策模型各投票一次，结果存 Redis 90 天；`/ai-decision` 展示概率与近 14 天成绩，访客操作不调用模型。`DECISION_PUZZLE_MODELS` / `DECISION_PUZZLE_RESERVE` 可调。
- 外部定时巡检 09:15 UTC：检查文章/云服务/广告位，异常才提醒（非 Vercel cron）
- 环境变量：`CRON_SECRET`、`OPENROUTER_API_KEY`、`TAVILY_API_KEY`、`SUPABASE_SERVICE_ROLE_KEY` 已配，`OPENROUTER_API_KEYS`、`GITHUB_TOKEN`、`DEEPSEEK_API_KEY`（DeepSeek 官方平台兜底）、决策模型与额度预留配置可选；API 历史日志与 newsletter 共用 service-role，newsletter 还需 `RESEND_API_KEY`、`NEWSLETTER_FROM`

## 变现（详见 MONETIZATION.md）
- 返佣链接：`lib/offers.js`（`AMAZON_TAG` / `TOOL_AFFILIATE` 工具覆盖表，改一处全站生效）
- 广告位：`lib/monetization.js`（AdSense）；埋点：`lib/track.js`（GA4 `affiliate_click` / `lead_open` / `newsletter_signup`；订阅事件带 `form_location=footer/article`）
- 周报邮件：`lib/newsletter.js`（Resend）
- 已停用：`lib/baidu-slots.js`、`lib/lead.js`（中文时代渠道，保留不投入）

## 合规与边界
- 财经内容须带"不构成投资建议"免责；热搜仅作灵感写**原创**，不复制来源正文；不热链外部图片。
- 不代用户注册账号（返佣/收款/KYC 须本人）；不机器自动发帖到 Reddit/X/HN。

## 关键文档
- `README.md` — 项目简介与快速开始
- `MONETIZATION.md` — 变现接入清单（按来钱快慢排序）
- `TODO.md` — 「下次运行直接照做」行动清单（含已全自动项，勿重复做）

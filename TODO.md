# TODO / 下一步行动清单

> 「下次运行直接照做」清单。站点是**英文 AI 站（AIWatcher）**，面向 Google 海外高 CPC 流量。
> 现状：内容引擎全自动（每日 3 篇）、广告上线、移动端适配、关键词已跑、引流已发。**代码侧与引流侧基本就绪，唯一卡住返佣的是「真实推广链接」。**

---

## 🤖 已全自动 / 已完成（勿重复做）
- **内容引擎**：每天 07:00 UTC 主跑 + 08:00 / 10:00 / 14:00 / 16:00 / 18:00 UTC 补位 `/api/seo/cron`，合计**每日 3 次发布/更新**（`SEO_DAILY_COUNT` 可调；默认 1 篇商业旧文证据刷新 + 新稿补位，`SEO_REFRESH_PER_DAY=0` 可关闭刷新；按「今天已发布/更新」扣减目标，补位只补缺口；Redis 并发锁防撞车；**自适应时间预算**按本次实测单篇耗时决定能否再开一篇，不超 300s 函数上限；单篇失败由备用关键词补位，连续失败 2 次即停；免费模型按历史与本次实测成功次数及 H1/篇幅/结构质量分排序，成功且质量高的优先；`OPENROUTER_API_KEYS` 可配额外 Key，额度/平台限流自动切换），自动发布+sitemap+SSR+IndexNow 推送；X/Reddit/HN 社媒文案在 `/seo` 后台「社媒文案」按钮按需生成+一键复制（不占 cron 预算）
- **大模型管线改革（12/30）**：新稿先经语义意图去重（`same_intent` 标 skipped、`complementary` 带差异化角度，模型失败降级）；正文先形成带 `source_url + 原文摘录 + unknowns + must_answer` 的证据包，伪造 URL 自动剔除；评审新增搜索意图满足度与原创价值；商业旧文每天优先刷新 1 篇并复用原 URL，后台「证据刷新」同样读取旧正文。辅助 Agent 与正文共用免费优先 → MiniMax → DeepSeek 顺序，摘要新增 `dedup` / `refresh` / `evidence`。
- **运行摘要**：`/api/health` 的 `lastCronSummary` 直接给出上次 cron 的生成篇数 / **当日累计 `dailyTotal`** / 跳过原因（`time-budget`·`consecutive-failures`·`keywords-exhausted`·`no-pending-keywords`·`daily-target-met`·`already-running`）/ 关键词余量 `pendingTotal` / 模型表现（ok·fail·short·quality）/ 账号切换（accounts，仅序号），巡检不用翻 Vercel 日志
- **API 持久化代码**：Redis 保存 7 天模型评分快照和按错误类型过期的账号冷却；Supabase `api_call_logs` 保存脱敏调用记录，调度读取近 7 天历史；存储失败自动降级，不保存密钥、提示词或正文。service-role 与建表已配置
- **文章质量**：提示词强制首行 H1 标题 + 正文 600–900 词（每节 ≥150 词）；正文低于 500 词视为偏短，自动换下一个免费模型重试（都不达标取最长）；单请求超时 25s→40s，避免长文被误杀
- **截断拦截**（12/30 加强）：截断（`finish_reason=length` 也算，即使末尾恰好是完整句子；含未闭合图片占位符、结尾不是完整句子）或低于 450 词（`SEO_MIN_PUBLISH_WORDS` 可调）的输出**不发布**，关键词留 pending 由下一档 cron 重试；已配置付费 Key 时自动走 MiniMax/DeepSeek 兜底，摘要看 `thinContent` / `models.truncated`（12/21–12/22 审计：14 篇里 4 篇截断）
- **主题防线**（12/30 加）：`Sora / Runway / Cursor / Kling / Suno` 等歧义名称需第二个 AI 技术上下文；生成材料、决策评审 `topic_fit`、发布前正文三层拦截离题内容，离题词标记 `skipped`，摘要新增 `offTopic`。存量离题文章和商业推荐旧年份自动 `noindex` 并移出 sitemap/RSS/首页内链。
- **热点策略（12/30）**：每日热点默认 2 篇，上午最多完成 2 次发布/更新，预留第 3 次给下午突发；14:00 / 16:00 / 18:00 UTC 均可补位。热点按搜索量、48h 时效、来源、商业意图和一手链接计算 `trendScore`，摘要 `trendPicks` 看前三候选；正文使用 breaking-trend 结构，已确认与未知分开，热点不足由常青词补位。
- **免费内容 API**：Google News RSS（按 AI 实体查英文新闻，英文搜索侧信号）/ Hacker News / arXiv / GDELT / GitHub 无需新 Key，已接入每日选题并按来源轮转取题；GitHub 热榜改为 API 实时新 AI 项目榜（静态旧榜仅作降级）；Tavily Basic 复用现有 Key，为每篇生成补充实时来源（约 90 credits/月，免费额度 1000/月）
- **搜索型选题 + 每日配比**：热点文章每日最多 2 篇（`SEO_NEWS_PER_DAY`，0 = 关闭；12 UTC 前预留下午槽位），其余发存量搜索意图关键词；新闻选题先抽「读者会搜的实体词」，再按该词加一次 Tavily 意图检索，提示词点明读者搜的是什么。抽不出实体就退回「标题即话题」，整句英文标题不再要求重复 5-8 次
- **决策模型**：每篇文章一次多问发布前评审（候选标题/编造风险/AI 主题相关性/搜索意图满足度/原创价值/商业意图/返佣位），额度不足或失败时改走 MiniMax/DeepSeek 兜底；社媒文案在免费模型全失败时同样走付费兜底，不再退回模板；`/ai-decision` 每日 06:30 UTC（在文章生成前运行）生成一道唯一最优解井字棋题并保存两个免费决策模型的投票与概率，页面展示近 14 天成绩
- **关键词燃料**：`english-keywords.sql` + `english-keywords-2.sql`（~100 个英文长尾）已在 Supabase 执行
- **引流**：已发 Reddit / X / Hacker News
- **云服务保活**：每日 06:00 UTC `/api/health`，报告 `lastCronRun`；**已验证在跑**（lastCronResult=authed）
- **每日巡检**：09:15 UTC 检查文章数/云服务/广告位/Cron，异常才提醒
- **广告**：AdSense 4 广告位 + Auto Ads，`ads.txt` 正确
- **英文化**：全站页面/新闻源（TechCrunch/Verge/VentureBeat 等）/文章/404/RSS/内链，默认 locale=en
- **IndexNow 加速收录**：新文章发布自动推 Bing/Yandex（ChatGPT 搜索用 Bing 索引）；存量已推 `scripts/indexnow-push.js`
- **9 个 SEO 目录页**：`/chinese-ai` `/free-ai-tools` `/ai-art-tools` `/ai-coding-tools` `/ai-assistants` `/ai-voice-tools` `/ai-video-tools` `/ai-productivity-tools` `/ai-search-tools`（已接入 `lib/toolsData.js` 统一工具库，卡片内链到详情页、FAQ 可见渲染并与 JSON-LD 一致）
- **pSEO 落地页矩阵（12/28 已上线代码）**：`/tools` + 81 个 `/tools/[slug]` 评测详情页、`/compare` + 40 组 `/compare/[slug]` 对比页、`/alternatives` + 81 个 `/alternatives/[slug]` 替代品页，全部 SSG 静态预渲染、进 sitemap/页头页脚首页导航，首屏带 `getToolOutbound` 官网/返佣 CTA。工具库改 `src/lib/toolsData.js` 一处即可。
- **工具证据刷新 Agent（12/30 代码完成）**：`npm run refresh:tools` dry-run，`--write` 写 `toolVerification.js`；官方域名 + 连续原文摘录双重校验，失败保留原数据，工具/对比页展示核验日期和来源。首批 10 个工具官网采集已跑通；本地缺模型 Key 时尚未生成验证 claims，配好后执行 `--write` 并审查 diff。
- **文章页 SEO/变现升级（12/28）**：H2 自动 `id` + 顶部 TOC 目录 + 可见面包屑 + `BreadcrumbList` schema；正文自动注入最多 3 个相关 `/tools/<slug>` 内链和「Tools mentioned」内链卡；中部 `article` 广告 + 桌面端 sticky `sidebar` 广告；生成器提示词加白名单内链指引、正文 `max_tokens` 4096→6144 减少截断。另清理了不可见 `FAQPage` JSON-LD、修了 `llm-leaderboard` 404 OG 图与 `zh-CN` schema。
- **8 个互动页**：AI 替代指数/图灵测试/AI 井字棋/AI 决策每日题/提示词生成器/大模型对比/绘画提示词库/周报生成器
- **邮件订阅**：`subscribers.sql` 已跑；文章页订阅表单已上线（12/15 补，此前只有 API 没有入口）；12/30 增加 `newsletter_signup` GA4 事件并区分 footer/article；**周报代码已就绪**（`/api/newsletter` 每周一 09:00 UTC 发近 7 天文章摘要，含退订链接；未配 key 自动跳过不发），待配 Resend 启用（service-role 已配）
- **移动端**：防横向溢出/图片自适应/触控优化
- 环境变量已配：`CRON_SECRET`、`OPENROUTER_API_KEY`、`TAVILY_API_KEY`；可选 `OPENROUTER_API_KEYS` 配额外 Key、`GITHUB_TOKEN` 提高 GitHub 限额；文章用 OpenRouter **动态选当前可用免费模型**（勿写死模型名）

---

## 🔴 返佣剩余动作（决定返佣能否收到钱，必须用户本人）
- [ ] **注册返佣账号并拿推广链接**（身份/收款/KYC 须本人，AI 无法代注册），按来钱快慢：
  1. **Amazon Associates**（affiliate-program.amazon.com）— 最快，~5 分钟申请无复杂 KYC；拿 tracking ID 填 `offers.js` 的 `AMAZON_TAG`，3 个书籍位立即带佣
  2. **DigitalOcean**（digitalocean.com/affiliates）— 月消费 10% × 12 个月，算力受众对口
  3. **Semrush**（semrush.com/partners）— $200/成交，SEO/AI 内容站对口
  4. （备选）Vultr（$35/推荐）、ElevenLabs（22%×12月）、Jasper/Copy.ai/Surfer（30–45% 循环）
- [ ] **填链接**：把推广链接贴进 `src/lib/offers.js` 对应 `url` 并把 `enabled` 改 `true`：
  - `cloud-gpu`（DO/Vultr）、`ai-tool-referral`（Semrush/ElevenLabs 等）、`stock-open-account`（暂不开，英文券商合规复杂）
  - 书籍位（`ai-book`/`llm-book`/`prompt-book`）现为 Amazon 搜索链接，填 `AMAZON_TAG` 即带佣
- [ ] **查 AdSense 后台**：确认曝光/收入、网站「就绪」。收入数字只在 AdSense 后台，代码看不到。
- [ ] **执行第三批关键词 SQL**：`scripts/english-keywords-3.sql`（~93 个**商业意图**词：pricing / vs / alternatives / best-for / GPU cloud），Supabase → SQL Editor 粘贴执行，去重安全。这类词排名后广告单价/返佣转化远高于资讯词。
- [ ] **启用每周 newsletter**（代码已就绪，只差 key）：
  1. resend.com 注册（免费 3000 封/月）→ Domains 验证 `zkwatcher.top`（按提示加 DNS 记录）→ 创建 API Key
  2. Vercel 加 2 个环境变量：`RESEND_API_KEY`、`NEWSLETTER_FROM`（如 `AIWatcher <weekly@zkwatcher.top>`）；`SUPABASE_SERVICE_ROLE_KEY` 已配，无需重复添加
  3. 手动测试：`curl -H "Authorization: Bearer $CRON_SECRET" "https://www.zkwatcher.top/api/newsletter?force=1"`；此后每周一 09:00 UTC 自动发，`/api/health` 的 `lastNewsletter` 看发送数/跳过原因

> 拿到链接发我，我填好、构建、上线、验证。

## 🟡 观察 / 等待
- [ ] **在 Vercel 配 `DEEPSEEK_API_KEY`**（DeepSeek 官方平台，按量付费）：免费模型全失败时兜底一次，代码已就绪。12/20、12/21 连续两天免费池被上游限流（429 挂 ~20s 才回、空内容），0 篇；配上后至少能出文。不配则维持「免费池差就 0 篇」。key 已在本地 `.env.local`，勿提交。
- [ ] 每日巡检看 `lastCronSummary.dailyTotal` = 3（07:00 主跑 + 08:00 / 10:00 / 14:00 / 16:00 / 18:00 补位合计；上午 `windowTarget=2` 是给下午热点预留，不是漏跑；Vercel cron 可能浮动几十分钟，正常）；没跑满先看 `skipped`，兜底是否生效看 `models.ok['minimax/DeepSeek-Flash']`，MiniMax 不可用再看 `models.ok['deepseek/deepseek-flash']`；有文章因截断/偏短被拒看 `thinContent`（关键词会自动重试，不是故障）
- [ ] 关键词池余量看 `lastCronSummary.pendingTotal`（12/14 余 112）：第二批已执行；**第三批 ~93 商业意图词 SQL 已生成待执行**（`scripts/english-keywords-3.sql`），执行后约再续 30 天燃料
- [x] 12/14 补位验证通过（端到端）：手动触发补位跑 `doneBefore:2 → generated:1 → dailyTotal:3`，关键词正是回填后的 `how to use ChatGPT`（重写优先级生效，12/18 左右 14 篇重写完）。**08:00 定时补位也自动触发**（08:56 UTC，漂移 ~56 分钟），正确报 `daily-target-met` 跳过——Vercel 双 cron 注册、扣减、去重全部验证。失败原因已可见：gemma 系 `429 Provider returned error`（共享免费池限流，多模型兜底已覆盖）、nemotron 系偶发 `empty content`。社媒文案仍走模板兜底，max_tokens 已提到 3000 观察明天是否恢复 LLM 文案
- [x] 存量 14 篇重写：`rewrite-thin-articles.sql` 已于 12/14 在 Supabase 执行，当天已重写 2 篇（ChatGPT vs Claude / best AI tools for coding）。按 keyword upsert 覆盖旧文、换新 URL、旧链接 404（未被收录，损失小）。进度看 `lastCronSummary.results`
- [x] 重写优先级回填 SQL 已执行并验证：12/14 补位跑取到的正是 `how to use ChatGPT`，14 篇约 12/18 重写完
- [x] **Google Search Console**：DNS 验证完成（TXT 记录已确认）+ sitemap 已提交（12/14）。旧中文页全 404、索引残留数周内自清；新英文页等收录起量，GSC 后台可看收录状态/覆盖错误，重点页可手动 Request Indexing
- [ ] GA4 把 `affiliate_click` / `lead_open` / `newsletter_signup` 设为转化（订阅事件已带 `form_location=footer/article`，可比较入口效果）
- [ ] **执行 `scripts/article-images-bucket.sql`（Supabase → SQL Editor）**：12/22 审计发现最近 14 篇配图全部回落 picsum；本地实测 MiniMax `image-01` 接口正常出图，失败在「上传 Supabase Storage」这步（bucket `article-images` 未建，或 service-role 未配）。执行后新文章配图即走自有存储；原因看 `lastCronSummary.images.errors`（如 `minimax: Bucket not found`）。Cloudflare Workers AI（`CF_ACCOUNT_ID`/`CF_API_TOKEN`）仍可选，未配不影响
- [ ] 12/21–12/22 已发布的 4 篇截断文章（`mxxdbof9uzgi` 57 词碎片、`mxy1yoibgsr9` 242 词、`mxy2asmz5dra`、`mxson2lawb4x`）**先不动**（12/22 用户决定）；要重写就把对应关键词改回 pending 让引擎重新生成

## ⏳ 规模期再做（收益低/风险高，延后）
- [ ] 根布局静态化渲染（日 UV 上千后再做）
- [ ] `/guru` 接真实 13F 数据（SEC），可做付费订阅
- [ ] 文章开放用户投稿时换 DOMPurify 完备 sanitizer

## ⚠️ 边界（勿越界）
- 不代注册账号；不机器自动发帖到 Reddit/X/HN（只生成文案人工发，防封号）
- 财经内容保留「不构成投资建议」；热搜仅作灵感写**原创**；不热链外部图片
- `NEXT_PUBLIC_*` 环境变量改动须**重新构建**（不是 redeploy）

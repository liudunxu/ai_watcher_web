import { getIndexableArticles } from '../lib/article'
import { TOOLS, COMPARISONS } from '../lib/toolsData'

// ISR 缓存 1 小时：新文章发布时 pipeline 会主动 revalidatePath('/sitemap.xml')，爬虫不会每次请求都触发全量查库。
export const revalidate = 3600

export default async function sitemap() {
  const baseUrl = 'https://www.zkwatcher.top'

  // 静态页不写 lastModified：每次请求都填当前时间属于虚假更新信号，Google 会忽略整站 lastmod。
  const staticPaths = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/articles', changeFrequency: 'daily', priority: 0.9 },
    { path: '/tools', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/compare', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/alternatives', changeFrequency: 'weekly', priority: 0.85 },
    { path: '/nav', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/ai', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/ai/deepseek', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai/claude', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai/coze', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai/perplexity', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/prompt', changeFrequency: 'weekly', priority: 0.6 },
    { path: '/prompt-generator', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-compare', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/chinese-ai', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/free-ai-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-art-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-coding-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-assistants', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-voice-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-video-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-productivity-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-search-tools', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/draw-prompts', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/weekly-report', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/maic', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/llm-leaderboard', changeFrequency: 'weekly', priority: 0.6 },
    { path: '/stock', changeFrequency: 'daily', priority: 0.7 },
    { path: '/stock/predict', changeFrequency: 'daily', priority: 0.7 },
    { path: '/guru', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/nvidia', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/alibaba', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/news/openclaw', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/github-rank', changeFrequency: 'weekly', priority: 0.6 },
    { path: '/claude-code-leak', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/harness', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/ai-quiz', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/turing-test', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-tictactoe', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/ai-decision', changeFrequency: 'daily', priority: 0.7 },
    { path: '/features', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/contact', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
  ]

  const staticPages = staticPaths.map(p => ({
    url: `${baseUrl}${p.path}`,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }))

  let articlePages = []
  try {
    const articles = await getIndexableArticles(500)
    articlePages = articles.map(article => ({
      url: `${baseUrl}${article.page_path || `/article/${article.article_id}`}`,
      lastModified: article.generated_at ? new Date(article.generated_at) : undefined,
      changeFrequency: 'weekly',
      priority: 0.7,
    }))
  } catch (error) {
    console.error('Sitemap: 获取文章列表失败', error)
  }

  const pseoPages = [
    ...TOOLS.map(tool => ({
      url: `${baseUrl}/tools/${tool.slug}`,
      changeFrequency: 'weekly',
      priority: 0.8,
    })),
    ...COMPARISONS.map(c => ({
      url: `${baseUrl}/compare/${c.slug}`,
      changeFrequency: 'weekly',
      priority: 0.8,
    })),
    ...TOOLS.map(tool => ({
      url: `${baseUrl}/alternatives/${tool.slug}`,
      changeFrequency: 'weekly',
      priority: 0.75,
    })),
  ]

  const seen = new Set()
  return [...staticPages, ...pseoPages, ...articlePages].filter(entry => {
    if (!entry.url || seen.has(entry.url)) return false
    seen.add(entry.url)
    return true
  })
}

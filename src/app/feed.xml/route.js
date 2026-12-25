import { getIndexableArticles } from '../../lib/article'

export const dynamic = 'force-dynamic'

const escapeXml = value => String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cdata = value => String(value || '').replace(/\]\]>/g, ']]]]><![CDATA[>')

export async function GET() {
  const baseUrl = 'https://www.zkwatcher.top'

  const staticItems = [
    { title: 'AI Tools Directory', url: '/ai', desc: 'Curated AI tools and guides' },
    { title: 'Latest AI Guides', url: '/articles', desc: 'Archive of all published plain-English AI guides' },
    { title: 'AI Prompt Generator', url: '/prompt-generator', desc: 'Generate high-quality prompts in one click' },
    { title: 'AI Model Comparison', url: '/ai-compare', desc: 'ChatGPT vs Claude vs DeepSeek vs Gemini' },
    { title: 'AI Art Prompt Library', url: '/draw-prompts', desc: 'Midjourney & Stable Diffusion prompts' },
    { title: 'LLM Coding Leaderboard', url: '/llm-leaderboard', desc: 'AI coding capability rankings' },
    { title: 'GitHub Trending', url: '/github-rank', desc: 'Trending open-source AI projects' },
  ]

  let articleItems = []
  try {
    const articles = await getIndexableArticles(50)
    articleItems = articles.map(a => ({
      title: a.title || a.keyword,
      url: a.page_path || `/article/${a.article_id}`,
      desc: a.description || `A plain-English guide to ${a.keyword}`,
      pubDate: a.generated_at ? new Date(a.generated_at).toUTCString() : null,
    }))
  } catch (e) {
    console.error('RSS: 获取文章失败', e?.message)
  }

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>AIWatcher - AI Tech, Tools &amp; Finance</title>
    <link>${baseUrl}</link>
    <description>AIWatcher - AI news, tools, prompts, finance and interactive experiences.</description>
    <language>en-US</language>
    <atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml" />
    <copyright>Copyright ${new Date().getFullYear()} AIWatcher</copyright>
    <managingEditor>contact@zkwatcher.top (AIWatcher)</managingEditor>
    <webMaster>contact@zkwatcher.top (AIWatcher)</webMaster>
    ${[...staticItems, ...articleItems].map(item => `
    <item>
      <title><![CDATA[${cdata(item.title)}]]></title>
      <link>${escapeXml(`${baseUrl}${item.url}`)}</link>
      <description><![CDATA[${cdata(item.desc)}]]></description>
      ${item.pubDate ? `<pubDate>${item.pubDate}</pubDate>` : ''}
      <guid isPermaLink="true">${escapeXml(`${baseUrl}${item.url}`)}</guid>
    </item>`).join('')}
  </channel>
</rss>`

  return new Response(rss, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}

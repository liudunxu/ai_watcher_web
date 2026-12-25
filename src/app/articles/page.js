import Link from 'next/link'
import { getIndexableArticles } from '../../lib/article'

export const revalidate = 3600

const BASE_URL = 'https://www.zkwatcher.top/articles'

export const metadata = {
  title: 'Latest AI Guides & Practical Tutorials',
  description: 'Browse all original, plain-English AI guides and tutorials from AIWatcher — covering ChatGPT, Claude, Gemini, DeepSeek, AI tools, comparisons, and pricing.',
  alternates: { canonical: BASE_URL },
}

export default async function ArticlesArchivePage() {
  // 瘦身列表走 unstable_cache（1 小时 TTL + 发布时标签失效），列表正文不重复从 DB 拉取
  const articles = await getIndexableArticles(500)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 py-12 px-5">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-10">
          <p className="text-cyan-300 text-xs font-semibold uppercase tracking-widest mb-3">AIWatcher Guides Library</p>
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">Latest AI Guides &amp; Tutorials</h1>
          <p className="text-white/60 max-w-2xl mx-auto text-sm md:text-base leading-relaxed">
            Practical, plain-English guides on AI models, tools, pricing, and comparisons. Every article below is selected for search usefulness and kept updated.
          </p>
        </header>

        {articles.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/70">
            <p className="mb-4">No guides are published right now. Explore our tool directories in the meantime.</p>
            <Link href="/ai" className="text-cyan-300 hover:underline">AI Tools Directory →</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {articles.map(article => {
              const href = article.page_path || `/article/${article.article_id}`
              const dateText = article.generated_at
                ? new Date(article.generated_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
                : ''
              return (
                <li key={article.article_id}>
                  <Link href={href} className="block h-full bg-white/5 border border-white/10 hover:bg-white/10 hover:border-cyan-400/40 rounded-2xl p-5 transition-colors">
                    <h2 className="text-white font-semibold text-base leading-snug mb-2">{article.title}</h2>
                    {article.description && <p className="text-white/55 text-xs leading-relaxed line-clamp-3 mb-3">{article.description}</p>}
                    {dateText && <p className="text-white/35 text-xs">{dateText}</p>}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

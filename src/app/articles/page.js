import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getIndexableArticles } from '../../lib/article'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50
const BASE_URL = 'https://www.zkwatcher.top/articles'

export async function generateMetadata({ searchParams }) {
  const rawPage = Number.parseInt(searchParams?.page || '1', 10)
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  return {
    title: page > 1 ? `Latest AI Guides & Tutorials - Page ${page}` : 'Latest AI Guides & Practical Tutorials',
    description: 'Browse all original, plain-English AI guides and tutorials from AIWatcher — covering ChatGPT, Claude, Gemini, DeepSeek, AI tools, comparisons, and pricing.',
    alternates: {
      canonical: page > 1 ? `${BASE_URL}?page=${page}` : BASE_URL,
    },
  }
}

export default async function ArticlesArchivePage({ searchParams }) {
  const rawPage = Number.parseInt(searchParams?.page || '1', 10)
  const requestedPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const articles = await getIndexableArticles(500)
  const totalPages = Math.max(1, Math.ceil(articles.length / PAGE_SIZE))

  if (requestedPage > totalPages && articles.length > 0) {
    redirect(totalPages > 1 ? `${BASE_URL}?page=${totalPages}` : BASE_URL)
  }

  const page = articles.length ? Math.min(requestedPage, totalPages) : 1
  const start = (page - 1) * PAGE_SIZE
  const pageArticles = articles.slice(start, start + PAGE_SIZE)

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

        {pageArticles.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/70">
            <p className="mb-4">No guides are published right now. Explore our tool directories in the meantime.</p>
            <Link href="/ai" className="text-cyan-300 hover:underline">AI Tools Directory →</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pageArticles.map(article => {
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

        {totalPages > 1 && (
          <nav aria-label="Archive pagination" className="mt-10 flex items-center justify-center gap-6 text-sm">
            {page > 1 ? (
              <Link href={page === 2 ? '/articles' : `/articles?page=${page - 1}`} className="px-4 py-2 rounded-lg bg-white/10 text-white hover:bg-white/20">
                ← Newer guides
              </Link>
            ) : <span className="text-white/25 px-4 py-2">← Newer guides</span>}
            <span className="text-white/50">Page {page} of {totalPages}</span>
            {page < totalPages ? (
              <Link href={`/articles?page=${page + 1}`} className="px-4 py-2 rounded-lg bg-white/10 text-white hover:bg-white/20">
                Older guides →
              </Link>
            ) : <span className="text-white/25 px-4 py-2">Older guides →</span>}
          </nav>
        )}
      </div>
    </div>
  )
}

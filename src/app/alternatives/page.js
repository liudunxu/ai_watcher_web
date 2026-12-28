import Link from 'next/link'
import RelatedTools from '../../components/RelatedTools'
import { AdBanner } from '../../components/Ads'
import { BreadcrumbSchema } from '../../components/SchemaMarkup'
import { BASE_URL, CATEGORY_SLUGS, TOOL_CATEGORIES, TOOLS, getToolsByCategory } from '../../lib/toolsData'

export const revalidate = 86400

const TITLE = 'AI Tool Alternatives - Best Free & Paid Alternatives'
const DESCRIPTION = `Compare the best alternatives to ${TOOLS.length} popular AI tools: free alternatives, pricing options and top picks by category.`

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${BASE_URL}/alternatives` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${BASE_URL}/alternatives`,
    siteName: 'AIWatcher',
    images: [{
      url: `${BASE_URL}/api/og-image?title=${encodeURIComponent('AI Tool Alternatives')}&desc=${encodeURIComponent('Best free & paid alternatives for popular AI tools')}`,
      width: 1200,
      height: 630,
      alt: TITLE,
    }],
  },
}

export default function AlternativesHubPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-6xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <span className="text-white/80">AI Tool Alternatives</span>
        </nav>
        <BreadcrumbSchema items={[{ name: 'Home', url: '/' }, { name: 'AI Tool Alternatives', url: '/alternatives' }]} />

        <header className="mb-10">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">AI Tool Alternatives</h1>
          <p className="text-white/70 text-lg max-w-3xl leading-relaxed mb-5">
            Looking for a cheaper, free or simply better fit than the tool you use today? Compare curated alternatives for {TOOLS.length} AI tools — with free tiers, pricing notes and side-by-side reviews.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/tools" className="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 text-sm font-semibold transition-colors">
              All tool reviews →
            </Link>
            <Link href="/compare" className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/80 hover:bg-white/10 text-sm font-medium transition-colors">
              Head-to-head comparisons →
            </Link>
          </div>
        </header>

        {CATEGORY_SLUGS.map((slug, idx) => {
          const info = TOOL_CATEGORIES[slug]
          const tools = getToolsByCategory(slug)
          if (!info || tools.length === 0) return null
          return (
            <section key={slug} className="mb-10">
              <h2 className="text-xl font-bold text-white mb-4">
                {info.name} alternatives
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {tools.map(tool => (
                  <Link
                    key={tool.slug}
                    href={`/alternatives/${tool.slug}`}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-cyan-400/30 transition-colors"
                  >
                    <span className="text-xl shrink-0">{tool.emoji}</span>
                    <span className="text-white/85 text-sm font-medium leading-snug">{tool.name} alternatives</span>
                  </Link>
                ))}
              </div>
              {idx === 2 && (
                <div className="mt-8">
                  <AdBanner placement="banner" />
                </div>
              )}
            </section>
          )
        })}

        <RelatedTools category="ai-assistants" />
      </div>
    </div>
  )
}

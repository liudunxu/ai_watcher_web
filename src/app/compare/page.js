import Link from 'next/link'
import RelatedTools from '../../components/RelatedTools'
import { AdBanner } from '../../components/Ads'
import { BreadcrumbSchema } from '../../components/SchemaMarkup'
import { BASE_URL, COMPARISONS, TOOL_CATEGORIES, getPrimaryCategory, getToolBySlug } from '../../lib/toolsData'

export const revalidate = 86400

const TITLE = 'AI Tool Comparisons - Side-by-Side Pricing & Features'
const DESCRIPTION = 'Compare popular AI tools head-to-head: ChatGPT vs Claude, Cursor vs Windsurf, Midjourney vs DALL-E and more. See pricing, free tiers, pros & cons and which to pick.'

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${BASE_URL}/compare` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${BASE_URL}/compare`,
    siteName: 'AIWatcher',
    images: [{
      url: `${BASE_URL}/api/og-image?title=${encodeURIComponent('AI Tool Comparisons')}&desc=${encodeURIComponent('Pricing, features & which AI tool is better')}`,
      width: 1200,
      height: 630,
      alt: TITLE,
    }],
  },
}

export default function CompareIndexPage() {
  const comparisons = COMPARISONS.map(c => ({
    ...c,
    toolA: getToolBySlug(c.a),
    toolB: getToolBySlug(c.b),
  })).filter(c => c.toolA && c.toolB)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <span className="text-white/80">AI Tool Comparisons</span>
        </nav>
        <BreadcrumbSchema items={[{ name: 'Home', url: '/' }, { name: 'AI Tool Comparisons', url: '/compare' }]} />

        <header className="mb-10">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">AI Tool Comparisons</h1>
          <p className="text-white/70 text-lg max-w-3xl leading-relaxed mb-5">
            Unsure between two AI tools? Each comparison breaks down pricing, free tiers, key features, pros and cons, and who should pick which — based on how the tools actually differ in daily work.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/ai-compare" className="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 text-sm font-semibold transition-colors">
              Interactive AI model comparator →
            </Link>
            <Link href="/tools" className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/80 hover:bg-white/10 text-sm font-medium transition-colors">
              Browse all AI tool reviews
            </Link>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
          {comparisons.map(c => {
            const catInfo = TOOL_CATEGORIES[getPrimaryCategory(c.toolA)]
            return (
              <Link
                key={c.slug}
                href={`/compare/${c.slug}`}
                className="bg-white/5 border border-white/10 hover:border-cyan-400/40 hover:bg-white/10 rounded-2xl p-5 transition-all group flex flex-col"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-xs text-white/45">{catInfo?.name || 'AI tools'}</span>
                  <span className="text-cyan-300 text-xs font-medium">Compare →</span>
                </div>
                <h2 className="text-white font-bold text-lg mb-2 group-hover:text-cyan-300 transition-colors">
                  {c.toolA.name} vs {c.toolB.name}
                </h2>
                <p className="text-white/60 text-sm leading-relaxed line-clamp-3">{c.note}</p>
              </Link>
            )
          })}
        </div>

        <AdBanner placement="banner" className="mb-8" />

        <RelatedTools category="ai-compare" />
      </div>
    </div>
  )
}

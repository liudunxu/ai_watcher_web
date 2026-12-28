import Link from 'next/link'
import ToolCard from '../../components/tools/ToolCard'
import RelatedTools from '../../components/RelatedTools'
import { AdBanner } from '../../components/Ads'
import { BreadcrumbSchema } from '../../components/SchemaMarkup'
import { BASE_URL, CATEGORY_SLUGS, COMPARISONS, TOOL_CATEGORIES, TOOLS, getComparisonBySlug, getToolBySlug, getToolsByCategory } from '../../lib/toolsData'

export const revalidate = 86400

const TITLE = 'AI Tools Directory - Reviews, Pricing & Comparisons'
const DESCRIPTION = `Browse ${TOOLS.length} AI tools reviewed with pricing, free tiers, pros & cons and alternatives. Compare popular AI assistants, coding, image and video tools side by side.`

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${BASE_URL}/tools` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${BASE_URL}/tools`,
    siteName: 'AIWatcher',
    images: [{
      url: `${BASE_URL}/api/og-image?title=${encodeURIComponent('AI Tools Directory')}&desc=${encodeURIComponent('Reviews, pricing & comparisons for 81 AI tools')}`,
      width: 1200,
      height: 630,
      alt: TITLE,
    }],
  },
}

const POPULAR_COMPARISONS = [
  'chatgpt-vs-claude',
  'chatgpt-vs-gemini',
  'claude-vs-deepseek',
  'perplexity-vs-chatgpt',
  'cursor-vs-windsurf',
  'cursor-vs-github-copilot',
  'claude-code-vs-cursor',
  'midjourney-vs-dall-e-3',
  'runway-vs-pika',
  'heygen-vs-synthesia',
  'elevenlabs-vs-murf',
  'suno-vs-udio',
]

export default function ToolsHubPage() {
  const categories = CATEGORY_SLUGS.map(slug => ({
    slug,
    info: TOOL_CATEGORIES[slug],
    tools: getToolsByCategory(slug),
  })).filter(c => c.info)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-6xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <span className="text-white/80">AI Tools Directory</span>
        </nav>
        <BreadcrumbSchema items={[{ name: 'Home', url: '/' }, { name: 'AI Tools Directory', url: '/tools' }]} />

        <header className="mb-10">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">AI Tools Directory</h1>
          <p className="text-white/70 text-lg max-w-3xl leading-relaxed mb-5">
            Independent overviews of {TOOLS.length} leading AI tools — what each costs, whether it has a real free tier, its strengths and weaknesses, and the best alternatives to consider.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/free-ai-tools" className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-sm font-semibold transition-colors">
              Free AI tools ({getToolsByCategory('free-ai-tools').length}) →
            </Link>
            <Link href="/compare" className="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 text-sm font-semibold transition-colors">
              Compare tools side by side →
            </Link>
            <Link href="/ai-compare" className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/80 hover:bg-white/10 text-sm font-medium transition-colors">
              Interactive model comparator
            </Link>
          </div>
        </header>

        <div className="flex flex-wrap gap-2 mb-10">
          {categories.map(({ slug, info }) => (
            <Link
              key={slug}
              href={`/${slug}`}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white text-xs font-medium transition-colors"
            >
              {info.name}
            </Link>
          ))}
        </div>

        {categories.map(({ slug, info, tools }, idx) => (
          <section key={slug} className="mb-12">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <h2 className="text-2xl font-bold text-white">
                <Link href={`/${slug}`} className="hover:text-cyan-300 transition-colors">
                  {info.h1}
                </Link>
              </h2>
              <Link href={`/${slug}`} className="text-cyan-300 hover:text-cyan-200 text-sm font-medium">
                View {info.name} directory →
              </Link>
            </div>
            <p className="text-white/55 text-sm mb-5">{info.subtitle}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tools.map(tool => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
            </div>
            {idx === 2 && (
              <div className="mt-8">
                <AdBanner placement="banner" />
              </div>
            )}
          </section>
        ))}

        <section className="bg-white/5 border border-white/10 rounded-2xl p-6 md:p-8 mb-10">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">Compare AI tools head-to-head</h2>
              <p className="text-white/60 text-sm">Side-by-side pricing, free tiers, pros &amp; cons and clear guidance on which tool to pick.</p>
            </div>
            <Link href="/compare" className="px-4 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/25 transition-colors">
              All {COMPARISONS.length} comparisons →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {POPULAR_COMPARISONS.map(slug => {
              const comp = getComparisonBySlug(slug)
              if (!comp) return null
              const a = getToolBySlug(comp.a)
              const b = getToolBySlug(comp.b)
              if (!a || !b) return null
              return (
                <Link
                  key={slug}
                  href={`/compare/${slug}`}
                  className="p-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-cyan-400/30 text-white text-sm font-medium transition-colors"
                >
                  {a.name} vs {b.name} →
                </Link>
              )
            })}
          </div>
        </section>

        <RelatedTools category="free-ai-tools" />
      </div>
    </div>
  )
}

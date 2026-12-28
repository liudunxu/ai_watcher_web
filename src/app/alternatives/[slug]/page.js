import Link from 'next/link'
import { notFound } from 'next/navigation'
import RelatedTools from '../../../components/RelatedTools'
import { AdBanner } from '../../../components/Ads'
import { BreadcrumbSchema, JsonLd } from '../../../components/SchemaMarkup'
import { getToolOutbound } from '../../../lib/offers'
import {
  BASE_URL,
  PRICING_NOTE,
  TOOL_CATEGORIES,
  TOOLS,
  getAlternativesForTool,
  getPrimaryCategory,
  getToolBySlug,
} from '../../../lib/toolsData'

export const dynamicParams = false
export const revalidate = 86400

export function generateStaticParams() {
  return TOOLS.map(t => ({ slug: t.slug }))
}

export async function generateMetadata({ params }) {
  const tool = getToolBySlug(params.slug)
  if (!tool) return { title: 'Alternatives Not Found' }

  const title = `Best ${tool.name} Alternatives - Free & Paid Options`
  const description = `Looking for ${tool.name} alternatives? Compare the best ${tool.name} competitors on pricing, free tiers, features and pros & cons.`
  return {
    title,
    description: description.length <= 155 ? description : description.slice(0, 152),
    alternates: { canonical: `${BASE_URL}/alternatives/${tool.slug}` },
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/alternatives/${tool.slug}`,
      siteName: 'AIWatcher',
      images: [{
        url: `${BASE_URL}/api/og-image?title=${encodeURIComponent(`${tool.name} Alternatives`)}&desc=${encodeURIComponent('Best free & paid options compared')}`,
        width: 1200,
        height: 630,
        alt: title,
      }],
    },
  }
}

export default function AlternativesPage({ params }) {
  const tool = getToolBySlug(params.slug)
  if (!tool) notFound()

  const primaryCat = getPrimaryCategory(tool)
  const categoryInfo = TOOL_CATEGORIES[primaryCat] || TOOL_CATEGORIES['ai-assistants']
  const outbound = getToolOutbound(tool)
  const alternatives = getAlternativesForTool(tool.slug, 8)

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Best ${tool.name} Alternatives`,
    description: `Top alternatives to ${tool.name} for ${categoryInfo.name}.`,
    numberOfItems: alternatives.length,
    itemListElement: alternatives.map((alt, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: alt.name,
      url: `${BASE_URL}/tools/${alt.slug}`,
    })),
  }

  const renderAltCard = (alt) => {
    const altOutbound = getToolOutbound(alt)
    return (
      <article key={alt.slug} className="bg-white/5 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition-colors flex flex-col h-full">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-2xl shrink-0">
              {alt.emoji}
            </div>
            <h3 className="text-white font-bold text-xl">
              <Link href={`/tools/${alt.slug}`} className="hover:text-cyan-300 transition-colors">{alt.name}</Link>
            </h3>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${alt.hasFreeTier ? 'bg-emerald-500/15 text-emerald-300' : 'bg-indigo-500/15 text-indigo-300'}`}>
            {alt.hasFreeTier ? `Free tier · ${alt.pricingModel}` : alt.pricingModel}
          </span>
        </div>

        <p className="text-white/65 text-sm leading-relaxed mb-4">{alt.tagline}</p>

        <div className="bg-white/5 rounded-xl p-3 mb-4">
          <p className="text-xs font-semibold text-cyan-300 mb-1">Best for</p>
          <p className="text-white/80 text-sm">{alt.bestFor}</p>
        </div>

        <ul className="space-y-1.5 mb-5 text-white/70 text-xs">
          {alt.pros.slice(0, 3).map(pro => (
            <li key={pro} className="flex items-start gap-2">
              <span className="text-emerald-400 shrink-0">+</span>
              <span>{pro}</span>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <Link href={`/tools/${alt.slug}`} className="text-cyan-300 hover:text-cyan-200 text-sm font-semibold">
            {alt.name} review &amp; pricing →
          </Link>
          <a
            href={altOutbound.url}
            target="_blank"
            rel={altOutbound.rel}
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
          >
            Visit site ↗
          </a>
        </div>
      </article>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link href="/tools" className="hover:text-white">AI Tools</Link>
          <span>/</span>
          <Link href={`/tools/${tool.slug}`} className="hover:text-white">{tool.name}</Link>
          <span>/</span>
          <span className="text-white/80">Alternatives</span>
        </nav>
        <BreadcrumbSchema items={[
          { name: 'Home', url: '/' },
          { name: 'AI Tools', url: '/tools' },
          { name: tool.name, url: `/tools/${tool.slug}` },
          { name: `${tool.name} Alternatives`, url: `/alternatives/${tool.slug}` },
        ]} />
        <JsonLd data={itemListSchema} />

        <header className="bg-white/5 border border-white/10 rounded-3xl p-6 md:p-8 mb-8">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-4">Best {tool.name} Alternatives</h1>
          <p className="text-white/70 leading-relaxed mb-2">{tool.tagline}</p>
          <p className="text-white/65 text-sm leading-relaxed mb-3">
            <span className="text-white/85 font-medium">What {tool.name} is best for:</span> {tool.bestFor}
          </p>
          <p className="text-white/60 text-sm leading-relaxed mb-6">
            If {tool.name} does not fit your budget, workflow or preferred feature set, the {alternatives.length} alternatives below are strong options worth comparing — with free tiers, pricing models and standout strengths for each.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/tools/${tool.slug}`}
              className="px-5 py-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 font-semibold text-sm transition-colors"
            >
              Read full {tool.name} review →
            </Link>
            <a
              href={outbound.url}
              target="_blank"
              rel={outbound.rel}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm transition-colors"
            >
              Visit {tool.name} official site ↗
            </a>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          {alternatives.slice(0, 4).map(renderAltCard)}
        </div>

        <AdBanner placement="feed" className="mb-8" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
          {alternatives.slice(4).map(renderAltCard)}
        </div>

        <section className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8 text-sm leading-relaxed text-white/70">
          <h2 className="text-white font-bold text-lg mb-2">How to choose the right {tool.name} alternative</h2>
          <p className="mb-2">
            Start with the job you need done rather than brand recognition: match each candidate&apos;s &quot;Best for&quot; summary to your main workflow, then check whether its free tier covers a real trial or just a demo. Also compare pricing models — a cheaper subscription with tight limits can cost more in practice than a generous flat plan.
          </p>
          <p className="text-white/45 text-xs">{PRICING_NOTE}</p>
        </section>

        <AdBanner placement="banner" className="mb-8" />

        <div className="mb-6 flex flex-wrap gap-3 text-sm">
          <Link href={`/${primaryCat}`} className="text-cyan-300 hover:underline">Browse all {categoryInfo.name} →</Link>
          <span className="text-white/30">|</span>
          <Link href="/compare" className="text-white/60 hover:text-white">Head-to-head comparisons</Link>
          <span className="text-white/30">|</span>
          <Link href="/tools" className="text-white/60 hover:text-white">All AI tools</Link>
        </div>

        <RelatedTools category={primaryCat} />
      </div>
    </div>
  )
}

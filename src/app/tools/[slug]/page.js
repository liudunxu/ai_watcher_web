import Link from 'next/link'
import { notFound } from 'next/navigation'
import ToolCard from '../../../components/tools/ToolCard'
import FaqList from '../../../components/tools/FaqList'
import VerificationNote from '../../../components/tools/VerificationNote'
import FAQSchema from '../../../components/FAQSchema'
import RelatedTools from '../../../components/RelatedTools'
import { AdBanner } from '../../../components/Ads'
import { BreadcrumbSchema, JsonLd } from '../../../components/SchemaMarkup'
import { getToolOutbound } from '../../../lib/offers'
import {
  BASE_URL,
  PRICING_NOTE,
  TOOL_CATEGORIES,
  TOOLS,
  buildToolFaqs,
  getAlternativesForTool,
  getComparisonsForTool,
  getPrimaryCategory,
  getToolBySlug,
} from '../../../lib/toolsData'

export const dynamicParams = false
export const revalidate = 86400

export function generateStaticParams() {
  return TOOLS.map(t => ({ slug: t.slug }))
}

function makeDescription(tool) {
  const full = `${tool.tagline} Compare ${tool.name} pricing, pros & cons and alternatives.`
  const base = full.length <= 155 ? full : tool.tagline
  return base.length <= 155 ? base : `${base.slice(0, 152).replace(/\s+\S*$/, '')}...`
}

export async function generateMetadata({ params }) {
  const tool = getToolBySlug(params.slug)
  if (!tool) return { title: 'Tool Not Found' }

  const title = `${tool.name} Review: Pricing, Pros & Cons, Alternatives`
  const description = makeDescription(tool)
  return {
    title,
    description,
    alternates: { canonical: `${BASE_URL}/tools/${tool.slug}` },
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/tools/${tool.slug}`,
      siteName: 'AIWatcher',
      images: [{
        url: `${BASE_URL}/api/og-image?title=${encodeURIComponent(`${tool.name} Review`)}&desc=${encodeURIComponent('Pricing, features, pros & cons, alternatives')}`,
        width: 1200,
        height: 630,
        alt: `${tool.name} Review`,
      }],
    },
  }
}

export default function ToolDetailPage({ params }) {
  const tool = getToolBySlug(params.slug)
  if (!tool) notFound()

  const primaryCat = getPrimaryCategory(tool)
  const categoryInfo = TOOL_CATEGORIES[primaryCat] || TOOL_CATEGORIES['ai-assistants']
  const outbound = getToolOutbound(tool)
  const comparisons = getComparisonsForTool(tool.slug, 6)
  const firstComparison = comparisons[0]
  const alternatives = getAlternativesForTool(tool.slug, 4)
  const faqs = buildToolFaqs(tool)

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    description: tool.tagline,
    url: `${BASE_URL}/tools/${tool.slug}`,
    sameAs: tool.website,
    applicationCategory: tool.categories.includes('ai-coding-tools') ? 'DeveloperApplication' : 'BusinessApplication',
    operatingSystem: 'Web Browser',
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link href="/tools" className="hover:text-white">AI Tools</Link>
          <span>/</span>
          <Link href={`/${primaryCat}`} className="hover:text-white">{categoryInfo.name}</Link>
          <span>/</span>
          <span className="text-white/80">{tool.name}</span>
        </nav>
        <BreadcrumbSchema items={[
          { name: 'Home', url: '/' },
          { name: 'AI Tools', url: '/tools' },
          { name: categoryInfo.name, url: `/${primaryCat}` },
          { name: tool.name, url: `/tools/${tool.slug}` },
        ]} />
        <JsonLd data={softwareSchema} />

        <header className="bg-white/5 border border-white/10 rounded-3xl p-6 md:p-8 mb-8">
          <div className="flex flex-wrap items-start gap-5 mb-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center text-4xl md:text-5xl shrink-0">
              {tool.emoji}
            </div>
            <div className="flex-1 min-w-[220px]">
              <h1 className="text-2xl md:text-4xl font-black text-white mb-3 leading-tight">
                {tool.name} Review: Pricing, Features &amp; Alternatives
              </h1>
              <p className="text-white/70 text-base md:text-lg leading-relaxed">{tool.tagline}</p>
            </div>
          </div>

          <div className="bg-cyan-500/10 border border-cyan-500/25 rounded-2xl p-4 mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300 mb-1">Best for</p>
            <p className="text-white/90 text-sm md:text-base leading-relaxed">{tool.bestFor}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={outbound.url}
              target="_blank"
              rel={outbound.rel}
              className="px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm transition-colors"
            >
              Visit {tool.name} Official Site →
            </a>
            <Link
              href={`/alternatives/${tool.slug}`}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm transition-colors"
            >
              {tool.name} alternatives
            </Link>
            {firstComparison && (
              <Link
                href={`/compare/${firstComparison.slug}`}
                className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300 font-medium text-sm transition-colors"
              >
                Compare {tool.name} →
              </Link>
            )}
          </div>
        </header>

        <section className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8">
          <h2 className="text-xl font-bold text-white mb-4">Pricing &amp; Key Facts</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div className="bg-white/5 rounded-xl p-4">
              <p className="text-white/50 text-xs mb-1">Pricing model</p>
              <p className="text-white font-semibold">{tool.pricingModel}</p>
            </div>
            <div className="bg-white/5 rounded-xl p-4">
              <p className="text-white/50 text-xs mb-1">Free tier</p>
              <p className={`font-semibold ${tool.hasFreeTier ? 'text-emerald-300' : 'text-amber-300'}`}>
                {tool.hasFreeTier ? 'Yes, free tier available' : 'No permanent free tier'}
              </p>
            </div>
            <div className="bg-white/5 rounded-xl p-4">
              <p className="text-white/50 text-xs mb-1">Category</p>
              <Link href={`/${primaryCat}`} className="text-cyan-300 hover:text-cyan-200 font-semibold text-sm">
                {categoryInfo.name} →
              </Link>
            </div>
          </div>
          <p className="text-white/80 text-sm leading-relaxed mb-2">{tool.pricingSummary}</p>
          <p className="text-white/45 text-xs">{PRICING_NOTE}</p>
          <VerificationNote tools={[tool]} className="mt-3" />
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-3">What is {tool.name}?</h2>
          <p className="text-white/75 leading-relaxed mb-5">{tool.overview}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-6">
              <h3 className="text-emerald-300 font-bold text-lg mb-3">Pros</h3>
              <ul className="space-y-2.5 text-white/80 text-sm">
                {tool.pros.map(pro => (
                  <li key={pro} className="flex items-start gap-2">
                    <span className="text-emerald-400 shrink-0">+</span>
                    <span>{pro}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-6">
              <h3 className="text-rose-300 font-bold text-lg mb-3">Cons</h3>
              <ul className="space-y-2.5 text-white/80 text-sm">
                {tool.cons.map(con => (
                  <li key={con} className="flex items-start gap-2">
                    <span className="text-rose-400 shrink-0">−</span>
                    <span>{con}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-6">
            <h3 className="text-white font-bold text-lg mb-3">Key features</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-white/75 text-sm">
              {tool.features.map(feature => (
                <li key={feature} className="flex items-start gap-2 bg-white/5 rounded-lg p-3">
                  <span className="text-cyan-300 shrink-0">✓</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h3 className="text-white font-bold text-lg mb-2">Who should use {tool.name}?</h3>
            <p className="text-white/75 text-sm leading-relaxed">{tool.bestFor}</p>
          </div>
        </section>

        <AdBanner placement="article" className="mb-8" />

        {comparisons.length > 0 && (
          <section className="mb-10">
            <h2 className="text-2xl font-bold text-white mb-4">{tool.name} vs the competition</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {comparisons.map(c => {
                const a = getToolBySlug(c.a)
                const b = getToolBySlug(c.b)
                if (!a || !b) return null
                return (
                  <Link
                    key={c.slug}
                    href={`/compare/${c.slug}`}
                    className="bg-white/5 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-5 transition-colors group"
                  >
                    <h3 className="text-white font-bold group-hover:text-cyan-300 transition-colors mb-2">
                      {a.name} vs {b.name} →
                    </h3>
                    <p className="text-white/55 text-sm line-clamp-2">{c.note}</p>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        <section className="mb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-2xl font-bold text-white">Best {tool.name} alternatives</h2>
            <Link href={`/alternatives/${tool.slug}`} className="text-cyan-300 hover:text-cyan-200 text-sm font-medium">
              See all {tool.name} alternatives →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {alternatives.map(alt => (
              <ToolCard key={alt.slug} tool={alt} />
            ))}
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-2xl font-bold text-white mb-4">Frequently asked questions about {tool.name}</h2>
          <FaqList faqs={faqs} />
        </section>
        <FAQSchema faqs={faqs} />

        <AdBanner placement="banner" className="mb-8" />

        <div className="mb-6 flex flex-wrap gap-3 text-sm">
          <Link href={`/${primaryCat}`} className="text-cyan-300 hover:underline">← Browse more {categoryInfo.name}</Link>
          <span className="text-white/30">|</span>
          <Link href="/tools" className="text-white/60 hover:text-white">All AI tools</Link>
          <span className="text-white/30">|</span>
          <Link href="/compare" className="text-white/60 hover:text-white">Tool comparisons</Link>
        </div>

        <RelatedTools category={primaryCat} />
      </div>
    </div>
  )
}

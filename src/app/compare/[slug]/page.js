import Link from 'next/link'
import { notFound } from 'next/navigation'
import FaqList from '../../../components/tools/FaqList'
import VerificationNote from '../../../components/tools/VerificationNote'
import FAQSchema from '../../../components/FAQSchema'
import RelatedTools from '../../../components/RelatedTools'
import { AdBanner } from '../../../components/Ads'
import { BreadcrumbSchema, JsonLd } from '../../../components/SchemaMarkup'
import { getToolOutbound } from '../../../lib/offers'
import {
  BASE_URL,
  COMPARISONS,
  PRICING_NOTE,
  getComparisonsForTool,
  getComparisonBySlug,
  getToolBySlug,
} from '../../../lib/toolsData'

export const dynamicParams = false
export const revalidate = 86400

export function generateStaticParams() {
  return COMPARISONS.map(c => ({ slug: c.slug }))
}

export async function generateMetadata({ params }) {
  const c = getComparisonBySlug(params.slug)
  if (!c) return { title: 'Comparison Not Found' }
  const A = getToolBySlug(c.a)
  const B = getToolBySlug(c.b)
  if (!A || !B) return { title: 'Comparison Not Found' }

  const title = `${A.name} vs ${B.name}: Pricing, Features & Which Is Better`
  const description = `${A.name} vs ${B.name}: compare pricing, free tiers, pros & cons and features to see which AI tool is better for you.`
  return {
    title,
    description,
    alternates: { canonical: `${BASE_URL}/compare/${c.slug}` },
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/compare/${c.slug}`,
      siteName: 'AIWatcher',
      images: [{
        url: `${BASE_URL}/api/og-image?title=${encodeURIComponent(`${A.name} vs ${B.name}`)}&desc=${encodeURIComponent('Pricing, features & which is better')}`,
        width: 1200,
        height: 630,
        alt: `${A.name} vs ${B.name}`,
      }],
    },
  }
}

function lowerFirst(str) {
  return str ? str.charAt(0).toLowerCase() + str.slice(1) : ''
}

export default function ComparisonDetailPage({ params }) {
  const c = getComparisonBySlug(params.slug)
  if (!c) notFound()
  const A = getToolBySlug(c.a)
  const B = getToolBySlug(c.b)
  if (!A || !B) notFound()

  const outboundA = getToolOutbound(A)
  const outboundB = getToolOutbound(B)
  const title = `${A.name} vs ${B.name}`

  const relatedMap = new Map()
  for (const item of [...getComparisonsForTool(c.a, 8), ...getComparisonsForTool(c.b, 8)]) {
    if (item.slug !== c.slug && !relatedMap.has(item.slug)) {
      relatedMap.set(item.slug, item)
    }
  }
  const related = Array.from(relatedMap.values()).slice(0, 6)

  const faqs = [
    {
      question: `Is ${A.name} better than ${B.name}?`,
      answer: `It depends on your priorities. Choose ${A.name} if ${lowerFirst(c.pickA)} Choose ${B.name} if ${lowerFirst(c.pickB)}`,
    },
    {
      question: `Is ${A.name} or ${B.name} cheaper?`,
      answer: `${A.name} (${A.pricingModel}): ${A.pricingSummary} ${B.name} (${B.pricingModel}): ${B.pricingSummary} ${PRICING_NOTE}`,
    },
    {
      question: `Do ${A.name} and ${B.name} offer free tiers?`,
      answer: `${A.name} ${A.hasFreeTier ? 'has a free tier' : 'does not have a permanent free tier'} (${A.pricingModel}), while ${B.name} ${B.hasFreeTier ? 'has a free tier' : 'does not have a permanent free tier'} (${B.pricingModel}). Check each official site for current usage limits.`,
    },
  ]

  const rows = [
    { label: 'Pricing model', a: A.pricingModel, b: B.pricingModel },
    {
      label: 'Free tier',
      a: A.hasFreeTier ? 'Yes — free tier available' : 'No permanent free tier',
      b: B.hasFreeTier ? 'Yes — free tier available' : 'No permanent free tier',
    },
    { label: 'Pricing summary', a: A.pricingSummary, b: B.pricingSummary },
    { label: 'Best for', a: A.bestFor, b: B.bestFor },
  ]

  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${title}: Pricing, Features & Which Is Better`,
    description: c.note,
    url: `${BASE_URL}/compare/${c.slug}`,
    isPartOf: { '@type': 'WebSite', name: 'AIWatcher', url: BASE_URL },
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link href="/compare" className="hover:text-white">Comparisons</Link>
          <span>/</span>
          <span className="text-white/80">{title}</span>
        </nav>
        <BreadcrumbSchema items={[
          { name: 'Home', url: '/' },
          { name: 'Comparisons', url: '/compare' },
          { name: title, url: `/compare/${c.slug}` },
        ]} />
        <JsonLd data={webPageSchema} />
        <FAQSchema faqs={faqs} />

        <header className="mb-8">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-4">{title}</h1>
          <p className="text-white/75 text-base md:text-lg leading-relaxed">{c.note}</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
          {[
            { tool: A, outbound: outboundA },
            { tool: B, outbound: outboundB },
          ].map(({ tool, outbound }) => (
            <div key={tool.slug} className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-2xl">
                  {tool.emoji}
                </div>
                <div>
                  <h2 className="text-white font-bold text-xl">{tool.name}</h2>
                  <p className="text-xs text-white/50">{tool.pricingModel}{tool.hasFreeTier ? ' · Free tier' : ''}</p>
                </div>
              </div>
              <p className="text-white/60 text-sm leading-relaxed mb-5">{tool.tagline}</p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={outbound.url}
                  target="_blank"
                  rel={outbound.rel}
                  className="px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors"
                >
                  Visit {tool.name} ↗
                </a>
                <Link
                  href={`/tools/${tool.slug}`}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors"
                >
                  {tool.name} review
                </Link>
              </div>
            </div>
          ))}
        </div>

        <section className="mb-10">
          <h2 className="text-2xl font-bold text-white mb-4">{A.name} vs {B.name} side by side</h2>
          <div className="overflow-x-auto bg-white/5 border border-white/10 rounded-2xl">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-white/10 bg-white/5">
                  <th className="p-4 text-white/60 text-xs font-semibold uppercase tracking-wider w-40">Aspect</th>
                  <th className="p-4 text-white font-bold text-sm">{A.name}</th>
                  <th className="p-4 text-white font-bold text-sm">{B.name}</th>
                </tr>
              </thead>
              <tbody className="text-sm text-white/75">
                {rows.map(row => (
                  <tr key={row.label} className="border-b border-white/10 align-top">
                    <th className="p-4 font-semibold text-white/90">{row.label}</th>
                    <td className="p-4 leading-relaxed">{row.a}</td>
                    <td className="p-4 leading-relaxed">{row.b}</td>
                  </tr>
                ))}
                <tr className="border-b border-white/10 align-top">
                  <th className="p-4 font-semibold text-white/90">Top pros</th>
                  <td className="p-4">
                    <ul className="space-y-1.5">{A.pros.slice(0, 3).map(p => <li key={p}>+ {p}</li>)}</ul>
                  </td>
                  <td className="p-4">
                    <ul className="space-y-1.5">{B.pros.slice(0, 3).map(p => <li key={p}>+ {p}</li>)}</ul>
                  </td>
                </tr>
                <tr className="border-b border-white/10 align-top">
                  <th className="p-4 font-semibold text-white/90">Main cons</th>
                  <td className="p-4">
                    <ul className="space-y-1.5">{A.cons.slice(0, 3).map(p => <li key={p}>− {p}</li>)}</ul>
                  </td>
                  <td className="p-4">
                    <ul className="space-y-1.5">{B.cons.slice(0, 3).map(p => <li key={p}>− {p}</li>)}</ul>
                  </td>
                </tr>
                <tr className="align-top">
                  <th className="p-4 font-semibold text-white/90">Key features</th>
                  <td className="p-4">
                    <ul className="space-y-1.5">{A.features.map(f => <li key={f}>• {f}</li>)}</ul>
                  </td>
                  <td className="p-4">
                    <ul className="space-y-1.5">{B.features.map(f => <li key={f}>• {f}</li>)}</ul>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-white/45 text-xs mt-3">{PRICING_NOTE}</p>
          <VerificationNote tools={[A, B]} className="mt-3" />
        </section>

        <AdBanner placement="article" className="mb-10" />

        <section className="mb-10">
          <h2 className="text-2xl font-bold text-white mb-4">Who should pick which?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-cyan-500/5 border border-cyan-500/25 rounded-2xl p-6">
              <h3 className="text-cyan-300 font-bold text-lg mb-3">Choose {A.name} if…</h3>
              <p className="text-white/85 leading-relaxed mb-5">{c.pickA}</p>
              <div className="flex flex-wrap gap-3 text-xs font-medium">
                <Link href={`/tools/${A.slug}`} className="text-cyan-300 hover:underline">{A.name} full review →</Link>
                <Link href={`/alternatives/${A.slug}`} className="text-white/60 hover:text-white">{A.name} alternatives</Link>
              </div>
            </div>
            <div className="bg-indigo-500/5 border border-indigo-500/25 rounded-2xl p-6">
              <h3 className="text-indigo-300 font-bold text-lg mb-3">Choose {B.name} if…</h3>
              <p className="text-white/85 leading-relaxed mb-5">{c.pickB}</p>
              <div className="flex flex-wrap gap-3 text-xs font-medium">
                <Link href={`/tools/${B.slug}`} className="text-indigo-300 hover:underline">{B.name} full review →</Link>
                <Link href={`/alternatives/${B.slug}`} className="text-white/60 hover:text-white">{B.name} alternatives</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-2xl font-bold text-white mb-4">{A.name} vs {B.name} FAQ</h2>
          <FaqList faqs={faqs} />
        </section>

        {related.length > 0 && (
          <section className="mb-10">
            <h2 className="text-xl font-bold text-white mb-4">Related comparisons</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {related.map(rc => {
                const ra = getToolBySlug(rc.a)
                const rb = getToolBySlug(rc.b)
                if (!ra || !rb) return null
                return (
                  <Link
                    key={rc.slug}
                    href={`/compare/${rc.slug}`}
                    className="p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-cyan-400/30 text-white text-sm font-medium transition-colors"
                  >
                    {ra.name} vs {rb.name} →
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        <AdBanner placement="banner" className="mb-8" />

        <div className="mb-6 flex flex-wrap gap-3 text-sm">
          <Link href="/compare" className="text-cyan-300 hover:underline">← All AI tool comparisons</Link>
          <span className="text-white/30">|</span>
          <Link href="/tools" className="text-white/60 hover:text-white">AI Tools Directory</Link>
        </div>

        <RelatedTools category="ai-compare" />
      </div>
    </div>
  )
}

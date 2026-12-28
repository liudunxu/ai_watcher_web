import Link from 'next/link'
import ToolCard from '../../components/tools/ToolCard'
import FaqList from '../../components/tools/FaqList'
import ShareButtons from '../../components/ShareButtons'
import RelatedTools from '../../components/RelatedTools'
import { AdBanner } from '../../components/Ads'
import { BreadcrumbSchema } from '../../components/SchemaMarkup'
import { CATEGORY_SLUGS, TOOL_CATEGORIES, getPrimaryCategory, getToolsByCategory } from '../../lib/toolsData'

export const revalidate = 86400

const SLUG = 'free-ai-tools'

export default function FreeAiToolsPage() {
  const cat = TOOL_CATEGORIES[SLUG]
  const freeTools = getToolsByCategory(SLUG).filter(t => t.hasFreeTier)
  const groups = CATEGORY_SLUGS.map(catSlug => ({
    slug: catSlug,
    info: TOOL_CATEGORIES[catSlug],
    tools: freeTools.filter(t => getPrimaryCategory(t) === catSlug),
  })).filter(g => g.tools.length > 0)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link href="/tools" className="hover:text-white">AI Tools</Link>
          <span>/</span>
          <span className="text-white/80">Free AI Tools</span>
        </nav>
        <BreadcrumbSchema items={[{ name: 'Home', url: '/' }, { name: 'AI Tools', url: '/tools' }, { name: 'Free AI Tools', url: `/${SLUG}` }]} />

        <header className="mb-8">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">{cat.h1}</h1>
          <p className="text-white/65 text-lg mb-5">{freeTools.length} tools with a real free tier, grouped by what they do best</p>
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <Link href="/tools" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10">All AI tools hub</Link>
            <Link href="/compare" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10">Tool comparisons</Link>
            <Link href="/alternatives/chatgpt" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10">ChatGPT alternatives</Link>
            <Link href="/alternatives/claude" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10">Claude alternatives</Link>
            <Link href="/alternatives/midjourney" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10">Midjourney alternatives</Link>
          </div>
        </header>

        {groups.map((group, idx) => (
          <section key={group.slug} className="mb-10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-xl md:text-2xl font-bold text-white">
                <Link href={`/${group.slug}`} className="hover:text-emerald-300 transition-colors">
                  Free {group.info.name} ({group.tools.length})
                </Link>
              </h2>
              <Link href={`/${group.slug}`} className="text-emerald-300 hover:text-emerald-200 text-xs font-medium">
                Browse all {group.info.name} →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {group.tools.map(tool => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
            </div>
            {idx === 1 && (
              <div className="mt-8">
                <AdBanner placement="feed" />
              </div>
            )}
          </section>
        ))}

        <AdBanner placement="banner" className="mb-8" />

        <div className="mb-6">
          <ShareButtons title={cat.metaTitle} url={`/${SLUG}`} />
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8 text-white/70 text-sm leading-relaxed">
          <h2 className="text-white font-bold text-lg mb-2">A note on &quot;free&quot;</h2>
          <p>Every tool listed here has a usable free tier or ongoing free allowance, but limits and pricing change often. Free tiers may cap daily messages, generation credits, export quality or speed. Check each official site for current terms before relying on a tool for production work, and be mindful of what personal or confidential data you upload.</p>
        </div>

        <section className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4">Frequently asked questions</h2>
          <FaqList faqs={cat.faqs} />
        </section>

        <RelatedTools category={SLUG} />
      </div>
    </div>
  )
}

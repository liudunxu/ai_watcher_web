import { Fragment } from 'react'
import Link from 'next/link'
import ToolCard from '../../components/tools/ToolCard'
import FaqList from '../../components/tools/FaqList'
import ShareButtons from '../../components/ShareButtons'
import RelatedTools from '../../components/RelatedTools'
import AffiliateLink from '../../components/AffiliateLink'
import { AdBanner } from '../../components/Ads'
import { BreadcrumbSchema } from '../../components/SchemaMarkup'
import { TOOL_CATEGORIES, getToolsByCategory } from '../../lib/toolsData'

export const revalidate = 86400

const SLUG = 'ai-coding-tools'
const FEATURED_ALT_SLUGS = ['cursor', 'github-copilot', 'claude-code']

export default function AiCodingToolsPage() {
  const cat = TOOL_CATEGORIES[SLUG]
  const tools = getToolsByCategory(SLUG)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-10 px-5">
      <div className="max-w-5xl mx-auto">
        <nav className="text-sm text-white/50 mb-6 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <Link href="/tools" className="hover:text-white">AI Tools</Link>
          <span>/</span>
          <span className="text-white/80">{cat.name}</span>
        </nav>
        <BreadcrumbSchema items={[{ name: 'Home', url: '/' }, { name: 'AI Tools', url: '/tools' }, { name: cat.name, url: `/${SLUG}` }]} />

        <header className="mb-8">
          <h1 className="text-3xl md:text-4xl font-black text-white mb-3">{cat.h1}</h1>
          <p className="text-white/65 text-lg mb-5">{cat.subtitle} · {tools.length} tools reviewed</p>
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <Link href="/tools" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10">All AI tools hub</Link>
            <Link href="/compare" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10">Tool comparisons</Link>
            <Link href="/free-ai-tools" className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-emerald-300 hover:bg-white/10">Free AI tools</Link>
            {FEATURED_ALT_SLUGS.map(s => {
              const tool = tools.find(t => t.slug === s)
              return (
                <Link key={s} href={`/alternatives/${s}`} className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10">
                  {tool ? `${tool.name} alternatives` : 'Alternatives'}
                </Link>
              )
            })}
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          {tools.map((tool, i) => (
            <Fragment key={tool.slug}>
              {i === 8 && tools.length > 10 && (
                <div className="md:col-span-2"><AdBanner placement="feed" /></div>
              )}
              <ToolCard tool={tool} />
            </Fragment>
          ))}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8">
          <h2 className="text-white font-bold mb-3 text-center">Deals for developers</h2>
          <p className="text-white/50 text-sm mb-4 text-center">Cloud compute, AI tools &amp; a book to level up</p>
          <div className="flex flex-wrap justify-center gap-3">
            <AffiliateLink offer="cloud-gpu" />
            <AffiliateLink offer="ai-tool-referral" />
            <AffiliateLink offer="llm-book" />
          </div>
        </div>

        <AdBanner placement="banner" className="mb-8" />

        <div className="mb-6">
          <ShareButtons title={cat.metaTitle} url={`/${SLUG}`} />
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8 text-white/70 text-sm leading-relaxed">
          <h2 className="text-white font-bold text-lg mb-2">How to choose an AI coding tool</h2>
          <p>Want autocomplete in your current editor? Start with GitHub Copilot or Windsurf. Want an AI-first editor? Try Cursor. Want an agent that works across your whole repo from the terminal? Try Claude Code or Aider. Prefer open source and your own models? Look at Continue and Aider. Compare <Link href="/compare/cursor-vs-windsurf" className="text-cyan-300 underline">Cursor vs Windsurf</Link>, <Link href="/compare/cursor-vs-github-copilot" className="text-cyan-300 underline">Cursor vs GitHub Copilot</Link> and <Link href="/compare/claude-code-vs-cursor" className="text-cyan-300 underline">Claude Code vs Cursor</Link> to see which workflow fits you.</p>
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

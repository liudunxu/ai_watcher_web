import Link from 'next/link'
import { getToolOutbound } from '../../lib/offers'
import { TOOL_CATEGORIES } from '../../lib/toolsData'

export default function ToolCard({ tool }) {
  if (!tool) return null
  const outbound = getToolOutbound(tool)
  const tags = Array.from(new Set([
    ...((tool.categories || []).slice(0, 2).map(c => TOOL_CATEGORIES[c]?.name).filter(Boolean)),
    tool.pricingModel,
  ].filter(Boolean))).slice(0, 3)

  return (
    <div className="bg-white/5 border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-all flex flex-col h-full">
      <Link href={`/tools/${tool.slug}`} className="flex items-start gap-4 group">
        <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-2xl shrink-0">
          {tool.emoji}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <h3 className="text-white font-bold text-lg group-hover:text-cyan-300 transition-colors">{tool.name}</h3>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tool.hasFreeTier ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'}`}>
              {tool.hasFreeTier ? 'Free tier' : tool.pricingModel}
            </span>
          </div>
          <p className="text-white/60 text-sm leading-relaxed line-clamp-3">{tool.tagline}</p>
        </div>
      </Link>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4 mb-4">
          {tags.map(tag => (
            <span key={tag} className="px-2 py-0.5 bg-white/5 border border-white/10 text-white/60 rounded-md text-xs">{tag}</span>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
        <Link href={`/tools/${tool.slug}`} className="text-cyan-300 hover:text-cyan-200 text-sm font-medium transition-colors">
          Review &amp; alternatives →
        </Link>
        <a
          href={outbound.url}
          target="_blank"
          rel={outbound.rel}
          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
        >
          Visit site ↗
        </a>
      </div>
    </div>
  )
}

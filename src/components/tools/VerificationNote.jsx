function verifiedDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export default function VerificationNote({ tools, className = '' }) {
  const verified = tools.filter(tool => tool?.lastVerified && tool.verificationSources?.length)
  if (!verified.length) return null
  return (
    <div className={`space-y-1.5 text-xs text-white/45 ${className}`}>
      {verified.map(tool => (
        <p key={tool.slug}>
          {tool.name}: official {tool.verificationSources.length === 1 ? 'source' : 'sources'} checked {verifiedDate(tool.lastVerified)}.{' '}
          {tool.verificationSources.slice(0, 2).map((source, index) => (
            <span key={source.url}>
              {index > 0 && ' · '}
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-cyan-300/80 hover:text-cyan-200 underline underline-offset-2">
                Source {index + 1}
              </a>
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}

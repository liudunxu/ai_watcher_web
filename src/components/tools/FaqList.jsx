export default function FaqList({ faqs, dark = true }) {
  if (!faqs || faqs.length === 0) return null

  return (
    <div className="space-y-3">
      {faqs.map((faq, i) => (
        <details
          key={`${faq.question}-${i}`}
          className={dark
            ? 'bg-white/5 border border-white/10 rounded-xl px-5 py-4 group'
            : 'bg-white border border-slate-200 rounded-xl px-5 py-4 group'}
        >
          <summary className={`cursor-pointer font-semibold list-none flex items-center justify-between gap-4 ${dark ? 'text-white' : 'text-slate-900'}`}>
            <span>{faq.question}</span>
            <span className={`shrink-0 text-lg leading-none transition-transform group-open:rotate-45 ${dark ? 'text-cyan-300' : 'text-indigo-600'}`}>+</span>
          </summary>
          <p className={`mt-3 text-sm leading-relaxed ${dark ? 'text-white/70' : 'text-slate-600'}`}>{faq.answer}</p>
        </details>
      ))}
    </div>
  )
}

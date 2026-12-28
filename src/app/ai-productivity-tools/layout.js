import FAQSchema from '../../components/FAQSchema'
import { TOOL_CATEGORIES } from '../../lib/toolsData'

const cat = TOOL_CATEGORIES['ai-productivity-tools']

export const metadata = {
  title: cat.metaTitle,
  description: cat.metaDescription,
  alternates: { canonical: 'https://www.zkwatcher.top/ai-productivity-tools' },
  openGraph: {
    title: cat.metaTitle,
    description: cat.metaDescription,
    url: 'https://www.zkwatcher.top/ai-productivity-tools',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent(cat.name)}&desc=${encodeURIComponent(cat.subtitle)}`, width: 1200, height: 630 }],
  },
}

export default function Layout({ children }) {
  return (
    <>
      <FAQSchema faqs={TOOL_CATEGORIES['ai-productivity-tools'].faqs} />
      {children}
    </>
  )
}

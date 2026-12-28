export const metadata = {
  title: 'AI Weekly Report Generator - One-Click Weekly & Daily Work Reports',
  description: 'Free online weekly report generator: enter this week\'s key work items and get a clearly structured work report with a weekly summary, next week\'s plan, and issues & risks — ready to copy and submit.',
  keywords: ['weekly report generator', 'daily report generator', 'work report template', 'weekly status report', 'AI report writer', 'work summary'],
  openGraph: {
    title: 'AI Weekly Report Generator - Work Reports in One Click',
    description: 'Enter your key updates, get a structured weekly report',
    url: 'https://www.zkwatcher.top/weekly-report',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Weekly Report Generator')}&desc=${encodeURIComponent('Work Reports in One Click')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/weekly-report' },
}

export default function Layout({ children }) {
  return children
}

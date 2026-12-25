import './globals.css'
import GoogleAdSense from '../components/GoogleAdSense'
import GoogleAnalytics from '../components/GoogleAnalytics'
import OutboundTracker from '../components/OutboundTracker'
import { OrganizationSchema, WebSiteSchema } from '../components/SchemaMarkup'
import SiteHeader from '../components/SiteHeader'
import SiteFooter from '../components/SiteFooter'
import { I18nProvider } from '../components/I18nProvider'
import { getMetadata, t } from '../lib/i18n'

export const metadata = getMetadata()

export const viewport = {
  themeColor: '#1e293b',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

// 不在根布局调用 cookies()：那会让全站每一页都变成 no-store 动态 SSR。站点统一英文。
const SUPABASE_ORIGIN = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fxkrpwrdzxjuvmqpvjta.supabase.co').origin
  } catch {
    return null
  }
})()

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="alternate" type="application/rss+xml" title="AIWatcher RSS" href="/feed.xml" />
        {SUPABASE_ORIGIN && <link rel="preconnect" href={SUPABASE_ORIGIN} crossOrigin="anonymous" />}
        {SUPABASE_ORIGIN && <link rel="dns-prefetch" href={SUPABASE_ORIGIN} />}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content={t('site.name', 'en')} />

        <OrganizationSchema />
        <WebSiteSchema
          name={t('site.name', 'en')}
          url="https://www.zkwatcher.top"
          description={t('site.tagline', 'en')}
        />
      </head>
      <body className="min-h-screen flex flex-col">
        <I18nProvider>
          <SiteHeader />
          <main className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </I18nProvider>
        <GoogleAdSense />
        <GoogleAnalytics />
        <OutboundTracker />
      </body>
    </html>
  )
}

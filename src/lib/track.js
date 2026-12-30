/**
 * 转化埋点。GA4 + 百度统计双写，缺哪个用哪个。
 * 联盟点击、外链点击与邮件订阅共用此入口，未配置的平台自动跳过。
 */
export function trackEvent(name, params = {}) {
  if (typeof window === 'undefined') return

  const { category = 'monetization', label = '', value } = params

  if (typeof window.gtag === 'function') {
    window.gtag('event', name, { ...params })
  }

  if (Array.isArray(window._hmt)) {
    window._hmt.push(['_trackEvent', category, name, label, value])
  }
}

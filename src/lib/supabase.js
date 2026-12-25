import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder'

// 强制 no-store：避免 Next 数据缓存把旧的查询结果（如 sitemap 文章列表）缓存住
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) => fetch(url, { ...options, cache: 'no-store' }),
  },
})
// 公开文章/列表缓存读取专用：不带 no-store（no-store 在静态预渲染与 ISR 中会被 Next 判为动态调用并拒绝缓存）。
// 与 unstable_cache('seo-articles') 搭配：发布时 revalidateTag 会同时失效这里的内部 fetch 缓存。
export const supabasePublicRead = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: (url, options) => fetch(url, { ...options, cache: 'force-cache' }),
  },
})

export const metadata = {
  title: 'AI Art Prompt Library - Midjourney & Stable Diffusion Prompts',
  description: 'Free AI art prompt library: hand-picked, high-quality Midjourney / Stable Diffusion prompts for portraits, landscapes, Chinese style, sci-fi, animals and products. One-click copy, ready to use.',
  keywords: ['AI art prompts', 'Midjourney prompts', 'Stable Diffusion prompts', 'AI image prompts', 'art prompt library', 'AI art keywords'],
  openGraph: {
    title: 'AI Art Prompt Library - Midjourney & Stable Diffusion Prompts',
    description: 'Hand-picked art prompts, one-click copy',
    url: 'https://www.zkwatcher.top/draw-prompts',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Art Prompt Library')}&desc=${encodeURIComponent('Midjourney & Stable Diffusion Prompts')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/draw-prompts' },
}

export default function Layout({ children }) {
  return children
}

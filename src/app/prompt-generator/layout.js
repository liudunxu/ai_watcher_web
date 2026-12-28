export const metadata = {
  title: 'AI Prompt Generator - High-Quality Prompts in One Click',
  description: 'Free online AI prompt generator: pick a scenario (writing, coding, marketing, learning, AI art and more), enter your task, and get a structured, high-quality prompt ready to paste into ChatGPT, Claude or DeepSeek.',
  keywords: ['AI prompt generator', 'prompt generator', 'ChatGPT prompts', 'AI prompts', 'prompt engineering tool', 'AI writing prompts'],
  openGraph: {
    title: 'AI Prompt Generator - High-Quality Prompts in One Click',
    description: 'Pick a scenario, enter your task, get a structured prompt',
    url: 'https://www.zkwatcher.top/prompt-generator',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Prompt Generator')}&desc=${encodeURIComponent('High-Quality Prompts in One Click')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/prompt-generator' },
}

export default function Layout({ children }) {
  return children
}

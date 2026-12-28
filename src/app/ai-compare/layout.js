export const metadata = {
  title: 'AI Model Comparison - ChatGPT vs Claude vs DeepSeek vs Gemini',
  description: 'Free online AI model comparison tool: compare ChatGPT, Claude, DeepSeek, Gemini, Kimi, Qwen and more side by side — strengths, best use cases, Chinese support and open-source status — to pick the right AI for you.',
  keywords: ['AI model comparison', 'ChatGPT vs Claude', 'ChatGPT vs DeepSeek', 'AI tools comparison', 'best AI model', 'Gemini vs ChatGPT'],
  openGraph: {
    title: 'AI Model Comparison - ChatGPT vs Claude vs DeepSeek',
    description: 'Compare two models side by side and pick the right AI',
    url: 'https://www.zkwatcher.top/ai-compare',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Model Comparison')}&desc=${encodeURIComponent('ChatGPT vs Claude vs DeepSeek')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/ai-compare' },
}

export default function Layout({ children }) {
  return children
}

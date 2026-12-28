export const metadata = {
  title: 'Daily AI Decision Puzzle - Compare AI Model Judgments',
  description: 'Solve a new tic-tac-toe decision puzzle every day, compare free AI decision models, and see their choices, confidence, and probability distributions.',
  keywords: ['AI decision model', 'AI decision puzzle', 'decision model benchmark', 'AI probability', 'tic-tac-toe AI'],
  openGraph: {
    title: 'Daily AI Decision Puzzle',
    description: 'Can AI decision models find the best move? Pick yours and compare their judgments.',
    url: 'https://www.zkwatcher.top/ai-decision',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('Daily AI Decision Puzzle')}&desc=${encodeURIComponent('Compare AI choices and confidence')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/ai-decision' },
}

export default function Layout({ children }) {
  return children
}

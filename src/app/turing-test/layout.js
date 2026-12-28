export const metadata = {
  title: 'Turing Test Challenge - Can You Tell AI from Human?',
  description: 'A fun Turing Test game: each round shows two paragraphs — one AI-style, one human. Can you tell them apart? Test your radar for AI writing. Free and shareable.',
  keywords: ['Turing test', 'AI or human', 'spot AI writing', 'human or AI quiz', 'Turing test game', 'AI writing detection'],
  openGraph: {
    title: 'Turing Test Challenge - Can You Tell AI from Human?',
    description: 'A fun Turing Test — how good is your radar for AI writing?',
    url: 'https://www.zkwatcher.top/turing-test',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('Turing Test Challenge')}&desc=${encodeURIComponent('Can You Tell AI from Human?')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/turing-test' },
}

export default function Layout({ children }) {
  return children
}

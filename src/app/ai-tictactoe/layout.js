export const metadata = {
  title: 'AI Tic-Tac-Toe - Beat the Unbeatable AI',
  description: 'Play tic-tac-toe online against a minimax AI that is theoretically unbeatable. Can you force a draw? Free, no download required — a quick workout for your strategic thinking.',
  keywords: ['AI tic-tac-toe', 'tic tac toe', 'unbeatable AI', 'minimax algorithm', 'tic tac toe against AI', 'AI mini game'],
  openGraph: {
    title: 'AI Tic-Tac-Toe - Beat the Unbeatable AI',
    description: 'Your opponent is a minimax AI. Can you force a draw?',
    url: 'https://www.zkwatcher.top/ai-tictactoe',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Tic-Tac-Toe')}&desc=${encodeURIComponent('Beat the Unbeatable AI')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/ai-tictactoe' },
}

export default function Layout({ children }) {
  return children
}

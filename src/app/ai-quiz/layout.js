export const metadata = {
  title: 'AI Replacement Index Quiz - Will AI Replace Your Job?',
  description: 'Take this 8-question quiz to find out how likely AI is to replace your job (your AI Replacement Index). Learn which skills are hardest to automate and plan your career for the AI era. Free, with shareable results.',
  keywords: ['AI replacement index', 'will AI replace my job', 'AI career quiz', 'AI job automation', 'jobs safe from AI', 'future of work AI'],
  openGraph: {
    title: 'AI Replacement Index Quiz - Will AI Replace Your Job?',
    description: '8 questions to find out how likely AI is to replace your job',
    url: 'https://www.zkwatcher.top/ai-quiz',
    siteName: 'AIWatcher',
    images: [{ url: `https://www.zkwatcher.top/api/og-image?title=${encodeURIComponent('AI Replacement Index Quiz')}&desc=${encodeURIComponent('Will AI Replace Your Job?')}`, width: 1200, height: 630 }],
  },
  alternates: { canonical: 'https://www.zkwatcher.top/ai-quiz' },
}

export default function Layout({ children }) {
  return children
}

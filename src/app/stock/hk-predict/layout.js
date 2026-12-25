export const metadata = {
  title: 'HK Stock Prediction - Hang Seng Analysis',
  description: 'A HK-stock prediction tool analyzing the Hang Seng Index and HK stocks. For reference only, not investment advice.',
  keywords: ['HK stock prediction','Hang Seng Index','HK stock analysis','HK stock forecast','stock prediction'],
  openGraph: {
    title: 'HK Stock Prediction - Hang Seng Analysis',
    description: 'A HK-stock prediction tool analyzing the Hang Seng Index and HK stocks. For reference only, not investment advice.',
    url: 'https://www.zkwatcher.top/stock/hk-predict',
    type: 'website',
  },
  alternates: {
    canonical: 'https://www.zkwatcher.top/stock/hk-predict',
  },
  // 与 /stock/predict 客户端表单几乎完全同文（正文 <200 词），合并到主预测页索引，防门页/重复薄页判定
  robots: { index: false, follow: true },
}

export default function Layout({ children }) {
  return children
}

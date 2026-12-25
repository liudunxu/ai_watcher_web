import { getArticleById, renderArticleHtml, firstImage } from '../../../lib/article'
import { isIndexableArticle } from '../../../lib/articleQuality'

// metadata 放在 [keyword] 段内才能拿到 params；直连 Supabase，避免回环 fetch 多一次函数调用。
export async function generateMetadata({ params }) {
  const articleId = params?.keyword || ''
  const article = await getArticleById(articleId)

  if (!article) {
    // notFound() 触发 Next 内置唯一 noindex 标签，不手动加 robots 避免重复
    return {
      title: 'Article Not Found',
      description: 'This article does not exist or has been moved.',
    }
  }

  const title = article.title
  const description = article.description || 'A plain-English guide from AIWatcher'
  const canonicalUrl = `https://www.zkwatcher.top/article/${encodeURIComponent(articleId)}`
  const image = firstImage(renderArticleHtml(article.content))
  // 存量薄碎片/未闭合占位符/伪引用页允许用户访问与传递链接权重（follow），但不进搜索索引（noindex）。
  const indexable = isIndexableArticle(article)

  return {
    title,
    description,
    keywords: article.keyword,
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: 'article',
      siteName: 'AIWatcher',
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    alternates: {
      canonical: canonicalUrl,
    },
  }
}

export default function ArticleSegmentLayout({ children }) {
  return children
}

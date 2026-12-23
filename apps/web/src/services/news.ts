import { buzzItems } from '../data/buzz.ts';
import { newsArticles } from '../data/news.ts';
import type { BuzzItem, NewsArticle, NewsCategory, Paginated } from '../types/index.ts';
import { delay } from './delay.ts';
import { matchesQuery, paginate } from './pagination.ts';

export interface NewsFilters {
  category?: NewsCategory;
  query?: string;
  page?: number;
  pageSize?: number;
}

export async function getNews(filters: NewsFilters = {}): Promise<Paginated<NewsArticle>> {
  await delay();
  const { category, query, page, pageSize } = filters;

  let results = [...newsArticles];

  if (category) {
    results = results.filter((article) => article.category === category);
  }

  if (query) {
    results = results.filter(
      (article) =>
        matchesQuery(article.title, query) ||
        matchesQuery(article.excerpt, query) ||
        matchesQuery(article.body, query),
    );
  }

  results.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  return paginate(results, page, pageSize);
}

export async function getNewsBySlug(slug: string): Promise<NewsArticle | null> {
  await delay();
  return newsArticles.find((article) => article.slug === slug) ?? null;
}

export async function getBuzz(): Promise<BuzzItem[]> {
  await delay();
  return [...buzzItems].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}

export async function getLatestNews(limit = 5): Promise<NewsArticle[]> {
  await delay();
  return [...newsArticles]
    .sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
    .slice(0, limit);
}

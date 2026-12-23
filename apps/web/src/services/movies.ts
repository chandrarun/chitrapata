import { movies } from '../data/movies.ts';
import { newsArticles } from '../data/news.ts';
import type { Movie, NewsArticle, Paginated } from '../types/index.ts';
import { delay } from './delay.ts';
import { matchesQuery, paginate } from './pagination.ts';

export interface MovieFilters {
  query?: string;
  status?: Movie['status'];
  page?: number;
  pageSize?: number;
}

export async function getNowShowing(): Promise<Movie[]> {
  await delay();
  return movies.filter((movie) => movie.theatreLabel !== undefined);
}

export async function getUpcoming(): Promise<Movie[]> {
  await delay();
  return movies.filter(
    (movie) => movie.upcomingLabel !== undefined && movie.theatreLabel === undefined,
  );
}

export async function getMovieBySlug(slug: string): Promise<Movie | null> {
  await delay();
  return movies.find((movie) => movie.slug === slug) ?? null;
}

export async function getMovies(filters: MovieFilters = {}): Promise<Paginated<Movie>> {
  await delay();
  const { query, status, page, pageSize } = filters;

  let results = [...movies];

  if (status) {
    results = results.filter((movie) => movie.status === status);
  }

  if (query) {
    results = results.filter(
      (movie) =>
        matchesQuery(movie.title, query) ||
        matchesQuery(movie.kannadaTitle ?? '', query) ||
        matchesQuery(movie.synopsis, query),
    );
  }

  return paginate(results, page, pageSize);
}

export async function getFeaturedHero(): Promise<Movie | NewsArticle> {
  await delay();
  const featuredMovie = movies.find((movie) => movie.featured);
  if (featuredMovie) {
    return featuredMovie;
  }

  const breakingNews = newsArticles.find((article) => article.labels.includes('BREAKING'));
  if (breakingNews) {
    return breakingNews;
  }

  return newsArticles[0]!;
}

export async function getProductionSpotlight(): Promise<Movie[]> {
  await delay();
  return movies.filter(
    (movie) =>
      movie.status !== 'released' ||
      (movie.productionStage !== 'release' && movie.upcomingLabel !== undefined),
  );
}

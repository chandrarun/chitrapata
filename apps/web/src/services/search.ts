import { galleryImages } from '../data/gallery.ts';
import { movies } from '../data/movies.ts';
import { newsArticles } from '../data/news.ts';
import { people } from '../data/people.ts';
import { testimonials } from '../data/testimonials.ts';
import type { SearchResults } from '../types/index.ts';
import { delay } from './delay.ts';
import { matchesQuery } from './pagination.ts';

export async function searchAll(query: string): Promise<SearchResults> {
  await delay();

  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return {
      movies: [],
      people: [],
      news: [],
      gallery: [],
      testimonials: [],
    };
  }

  const matchedMovies = movies.filter(
    (movie) =>
      matchesQuery(movie.title, normalizedQuery) ||
      matchesQuery(movie.kannadaTitle ?? '', normalizedQuery) ||
      matchesQuery(movie.synopsis, normalizedQuery),
  );

  const matchedPeople = people.filter(
    (person) =>
      matchesQuery(person.name, normalizedQuery) ||
      matchesQuery(person.kannadaName, normalizedQuery) ||
      matchesQuery(person.bio ?? '', normalizedQuery),
  );

  const matchedNews = newsArticles.filter(
    (article) =>
      matchesQuery(article.title, normalizedQuery) ||
      matchesQuery(article.excerpt, normalizedQuery) ||
      matchesQuery(article.body, normalizedQuery),
  );

  const matchedGallery = galleryImages.filter(
    (image) =>
      matchesQuery(image.alt, normalizedQuery) ||
      matchesQuery(image.caption, normalizedQuery),
  );

  const matchedPersonIds = new Set(matchedPeople.map((person) => person.id));
  const matchedMovieIds = new Set(matchedMovies.map((movie) => movie.id));

  const matchedTestimonials = testimonials.filter((testimonial) => {
    if (matchesQuery(testimonial.quote, normalizedQuery)) {
      return true;
    }
    if (testimonial.movieId && matchedMovieIds.has(testimonial.movieId)) {
      return true;
    }
    if (matchedPersonIds.has(testimonial.personId)) {
      return true;
    }
    return false;
  });

  return {
    movies: matchedMovies,
    people: matchedPeople,
    news: matchedNews,
    gallery: matchedGallery,
    testimonials: matchedTestimonials,
  };
}

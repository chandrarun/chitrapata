import { useMemo } from 'react';
import { getMovies, getPeople } from '../services/index.ts';
import type { Movie, Person } from '../types/index.ts';
import { useAsyncData } from './useAsyncData.ts';

export interface Lookups {
  people: ReadonlyMap<string, Person>;
  movies: ReadonlyMap<string, Movie>;
}

const EMPTY: Lookups = { people: new Map(), movies: new Map() };

let cache: Promise<Lookups> | null = null;

function loadLookups(): Promise<Lookups> {
  cache ??= Promise.all([getPeople(), getMovies({ pageSize: 500 })]).then(
    ([people, movies]) => ({
      people: new Map(people.map((person) => [person.id, person])),
      movies: new Map(movies.items.map((movie) => [movie.id, movie])),
    }),
  );
  return cache;
}

/**
 * Shared id -> entity maps for resolving the `personId` / `movieId` references
 * carried by cast, crew, testimonials, gallery images and news articles.
 */
export function useLookups(): Lookups & { loading: boolean } {
  const { data, loading } = useAsyncData(loadLookups, []);
  return useMemo(() => ({ ...(data ?? EMPTY), loading }), [data, loading]);
}

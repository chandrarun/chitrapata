import { useEffect, useState } from 'react';
import { fetchSearch } from '../api/fallback.ts';
import { useSitePages } from '../lib/sitePages.ts';

export type SearchSuggestionMovie = {
  id: string;
  slug: string;
  title: string;
  poster: string | null;
  meta: string;
};

export type SearchSuggestionPerson = {
  id: string;
  slug: string;
  name: string;
  portrait: string | null;
  meta: string;
};

export type SearchSuggestionNews = {
  id: string;
  slug: string;
  title: string;
  meta: string;
};

export type SearchSuggestionFilmmaking = {
  id: string;
  slug: string;
  title: string;
  thumbnail: string | null;
  meta: string;
};

export type LiveSearchResults = {
  movies: SearchSuggestionMovie[];
  people: SearchSuggestionPerson[];
  news: SearchSuggestionNews[];
  filmmaking: SearchSuggestionFilmmaking[];
};

const EMPTY: LiveSearchResults = { movies: [], people: [], news: [], filmmaking: [] };

export interface DeferredSearchState {
  results: LiveSearchResults;
  searching: boolean;
  total: number;
  hasQuery: boolean;
}

type ApiMovie = {
  id?: string;
  slug: string;
  titleEn?: string;
  titleKn?: string | null;
  posterUrl?: string | null;
  year?: number | null;
  genres?: { nameEn?: string | null }[] | string[] | null;
};

type ApiPerson = {
  id?: string;
  slug: string;
  nameEn?: string;
  nameKn?: string | null;
  portraitUrl?: string | null;
  roles?: { profession: string }[];
};

type ApiNews = {
  id?: string;
  slug: string;
  headlineEn?: string;
  headlineKn?: string | null;
  category?: string | null;
};

type ApiFilmmaking = {
  id?: string;
  slug: string;
  title?: string;
  departmentNameEn?: string | null;
  thumbnailUrl?: string | null;
};

function genreLine(m: ApiMovie): string {
  const g = m.genres;
  if (!g?.length) return m.year ? String(m.year) : '';
  const names =
    typeof g[0] === 'string'
      ? (g as string[]).slice(0, 2)
      : (g as { nameEn?: string | null }[])
          .map((x) => x.nameEn)
          .filter(Boolean)
          .slice(0, 2);
  const line = names.join(', ');
  return [m.year, line].filter(Boolean).join(' · ');
}

export function useDeferredSearch(query: string, debounceMs = 220): DeferredSearchState {
  const trimmed = query.trim();
  const [found, setResults] = useState<LiveSearchResults>(EMPTY);
  const { pages } = useSitePages();
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (trimmed.length < 2) {
      setResults(EMPTY);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);

    const timer = setTimeout(() => {
      fetchSearch(trimmed)
        .then((payload) => {
          if (!active) return;
          const data = (payload as { data?: {
            movies?: ApiMovie[];
            people?: ApiPerson[];
            news?: ApiNews[];
            filmmaking?: ApiFilmmaking[];
          } })?.data ?? {};

          setResults({
            movies: (data.movies ?? []).map((m) => ({
              id: m.id ?? m.slug,
              slug: m.slug,
              title: m.titleEn || m.titleKn || m.slug,
              poster: m.posterUrl ?? null,
              meta: genreLine(m),
            })),
            people: (data.people ?? []).map((p) => ({
              id: p.id ?? p.slug,
              slug: p.slug,
              name: p.nameEn || p.nameKn || p.slug,
              portrait: p.portraitUrl ?? null,
              meta: (p.roles ?? [])
                .map((r) => r.profession.replaceAll('_', ' '))
                .slice(0, 2)
                .join(' · '),
            })),
            news: (data.news ?? []).map((n) => ({
              id: n.id ?? n.slug,
              slug: n.slug,
              title: n.headlineEn || n.headlineKn || n.slug,
              meta: (n.category ?? 'NEWS').replaceAll('_', ' '),
            })),
            filmmaking: (data.filmmaking ?? []).map((f) => ({
              id: f.id ?? f.slug,
              slug: f.slug,
              title: f.title || f.slug,
              thumbnail: f.thumbnailUrl ?? null,
              meta: f.departmentNameEn ?? 'Filmmaking',
            })),
          });
          setSearching(false);
        })
        .catch(() => {
          if (active) {
            setResults(EMPTY);
            setSearching(false);
          }
        });
    }, debounceMs);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, debounceMs]);

  const results: LiveSearchResults = {
    movies: pages.movies ? found.movies : [],
    people: pages.people ? found.people : [],
    news: pages.news ? found.news : [],
    filmmaking: pages.filmmaking ? found.filmmaking : [],
  };

  const total =
    results.movies.length +
    results.people.length +
    results.news.length +
    results.filmmaking.length;

  return {
    results,
    searching,
    total,
    hasQuery: trimmed.length >= 2,
  };
}

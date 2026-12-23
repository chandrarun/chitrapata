import { useQuery } from '@tanstack/react-query';
import { apiGet } from './client.ts';
import {
  fetchCalendar,
  fetchCinemaToday,
  fetchGalleries,
  fetchGallery,
  fetchMovie,
  fetchMovies,
  fetchMovieYears,
  fetchNews,
  fetchNewsArticle,
  fetchNewsFeed,
  fetchPeople,
  fetchPerson,
  fetchSearch,
  fetchReleasedToday,
  fetchRunningToday,
  fetchUpcomingReleases,
  fetchRecentlyReleased,
  fetchTheatreCities,
  fetchScripts,
  fetchScript,
} from './fallback.ts';

export function useCinemaToday() {
  return useQuery({
    queryKey: ['stats', 'cinema-today'],
    queryFn: fetchCinemaToday,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useMovies(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['movies', params],
    queryFn: () => fetchMovies(params),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useMovieYears() {
  return useQuery({
    queryKey: ['movies', 'years'],
    queryFn: fetchMovieYears,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useMovie(slug?: string) {
  return useQuery({
    queryKey: ['movie', slug],
    queryFn: () => fetchMovie(slug!),
    enabled: Boolean(slug),
    retry: 0,
  });
}

export function usePeople(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['people', params],
    queryFn: () => fetchPeople(params),
    retry: 0,
  });
}

export function usePerson(slug?: string) {
  return useQuery({
    queryKey: ['person', slug],
    queryFn: () => fetchPerson(slug!),
    enabled: Boolean(slug),
    retry: 0,
  });
}

export function usePersonSocialAccounts(slug?: string) {
  return useQuery({
    queryKey: ['person-social', slug],
    queryFn: () =>
      apiGet<{
        data: {
          platform: string;
          handle: string | null;
          profileUrl: string;
          verificationStatus: string;
          confidenceScore: number | null;
          displayName: string | null;
          officialBadge: boolean;
        }[];
      }>(`/people/${slug}/social-accounts`),
    enabled: Boolean(slug),
    staleTime: 60_000,
    retry: 0,
  });
}

export function useNews(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['news', params],
    queryFn: () => fetchNews(params),
    retry: 0,
  });
}

export function useNewsFeed(limit = 12) {
  return useQuery({
    queryKey: ['news', 'feed', 'v2-posters', limit],
    queryFn: () => fetchNewsFeed(limit),
    staleTime: 60_000,
    refetchOnMount: 'always',
    retry: 1,
  });
}

export function useNewsArticle(slug?: string) {
  return useQuery({
    queryKey: ['news-article', slug],
    queryFn: () => fetchNewsArticle(slug!),
    enabled: Boolean(slug),
    retry: 0,
  });
}

export function useGalleries(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['gallery', params],
    queryFn: () => fetchGalleries(params),
    retry: 0,
  });
}

export function useGallery(slug?: string) {
  return useQuery({
    queryKey: ['gallery-detail', slug],
    queryFn: () => fetchGallery(slug!),
    enabled: Boolean(slug),
    retry: 0,
  });
}

export function useCalendar(month?: string) {
  return useQuery({
    queryKey: ['calendar', month],
    queryFn: () => fetchCalendar(month),
    retry: 0,
  });
}

export function useSearch(q: string) {
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => fetchSearch(q),
    enabled: q.trim().length >= 2,
    retry: 0,
  });
}

export function useReleasedToday() {
  return useQuery({
    queryKey: ['movies', 'released-today'],
    queryFn: fetchReleasedToday,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useRunningToday(city?: string) {
  return useQuery({
    queryKey: ['movies', 'running-today', city ?? 'all'],
    queryFn: () => fetchRunningToday(city),
    staleTime: 60_000,
    retry: 0,
  });
}

export function useUpcomingReleases() {
  return useQuery({
    queryKey: ['movies', 'upcoming-releases'],
    queryFn: fetchUpcomingReleases,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useRecentlyReleased() {
  return useQuery({
    queryKey: ['movies', 'recently-released'],
    queryFn: fetchRecentlyReleased,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useTheatreCities() {
  return useQuery({
    queryKey: ['theatres', 'cities'],
    queryFn: fetchTheatreCities,
    staleTime: 300_000,
    retry: 0,
  });
}

export function useScripts(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['scripts', params],
    queryFn: () => fetchScripts(params),
    retry: 0,
  });
}

export function useScript(slug?: string) {
  return useQuery({
    queryKey: ['script', slug],
    queryFn: () => fetchScript(slug!),
    enabled: Boolean(slug),
    retry: 0,
  });
}

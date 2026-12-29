import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../api/client.ts';

export const SITE_PAGES = [
  { key: 'movies', label: 'Movies', path: '/movies', description: 'Film directory and movie pages' },
  { key: 'filmmaking', label: 'Filmmaking', path: '/filmmaking', description: 'Filmmaking tutorials' },
  { key: 'news', label: 'News', path: '/news', description: 'Cinema news' },
  { key: 'people', label: 'Gallery', path: '/people', description: 'Stars, crew and photo galleries' },
  { key: 'scripts', label: 'Scripts', path: '/scripts', description: 'Film scripts' },
  { key: 'calendar', label: 'Calendar', path: '/calendar', description: 'Release calendar' },
  { key: 'search', label: 'Search', path: '/search', description: 'Site search' },
  { key: 'contact', label: 'Contact', path: '/contact', description: 'Contact page' },
  { key: 'theatres', label: 'Theatres', path: '/theatres', description: 'Theatres across Karnataka' },
] as const;

export type SitePageKey = (typeof SITE_PAGES)[number]['key'];
export type SitePages = Record<SitePageKey, boolean>;
export type SiteConfigResponse = { data: { pages: SitePages } };

export const SITE_CONFIG_QUERY_KEY = ['site-config'];
const STORAGE_KEY = 'chitrapata.sitePages';

const DEFAULT_PAGES: SitePages = {
  movies: true,
  filmmaking: true,
  news: true,
  people: true,
  scripts: true,
  calendar: true,
  search: true,
  contact: true,
  theatres: false,
};

function readStored(): SitePages {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_PAGES, ...(JSON.parse(raw) as Partial<SitePages>) } : DEFAULT_PAGES;
  } catch {
    return DEFAULT_PAGES;
  }
}

let lastKnown = readStored();

export function storeSitePages(pages: SitePages) {
  lastKnown = pages;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pages));
  } catch {
    /* storage unavailable */
  }
}

export function sitePageForPath(path: string): SitePageKey | null {
  const segment = path.split(/[/?#]/)[1]?.toLowerCase() ?? '';
  if (segment === 'gallery' || segment === 'filmmakers') return 'people';
  return SITE_PAGES.find((p) => p.key === segment)?.key ?? null;
}

export function useSitePages() {
  const query = useQuery({
    queryKey: SITE_CONFIG_QUERY_KEY,
    queryFn: async () => {
      const res = await apiGet<SiteConfigResponse>('/site-config');
      storeSitePages(res.data.pages);
      return res;
    },
    staleTime: 60_000,
    retry: 0,
  });
  const pages = query.data?.data.pages ?? lastKnown;
  const isPathEnabled = useCallback(
    (path: string) => {
      const key = sitePageForPath(path);
      return key == null || pages[key];
    },
    [pages],
  );
  return { pages, isPathEnabled, isLoading: query.isLoading };
}

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';

export function requireTmdbKey(): string {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'TMDB_API_KEY is missing. Get a free key at https://www.themoviedb.org/settings/api and add it to .env',
    );
  }
  return key;
}

export function tmdbImage(pathValue: string | null | undefined, size: 'w500' | 'w780' | 'original' = 'w500') {
  if (!pathValue) return null;
  return `${IMG}/${size}${pathValue}`;
}

async function tmdbFetch<T>(pathname: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const key = requireTmdbKey();
  const url = new URL(`${BASE}${pathname}`);
  url.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`TMDB ${pathname} failed (${res.status}): ${body.slice(0, 200)}`);
      }
      return res.json() as Promise<T>;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Retry transient network failures only
      if (!/fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(msg) || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export type TmdbMovieListItem = {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  genre_ids: number[];
  original_language: string;
  popularity: number;
};

export type TmdbPaged<T> = {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
};

export type TmdbMovieDetails = TmdbMovieListItem & {
  runtime: number | null;
  genres: { id: number; name: string }[];
  status: string;
  tagline: string;
  imdb_id: string | null;
};

export type TmdbCast = {
  id: number;
  name: string;
  original_name: string;
  character: string;
  profile_path: string | null;
  gender: number;
  order: number;
};

export type TmdbCrew = {
  id: number;
  name: string;
  original_name: string;
  job: string;
  department: string;
  profile_path: string | null;
  gender: number;
};

export type TmdbCredits = {
  cast: TmdbCast[];
  crew: TmdbCrew[];
};

export type TmdbPersonDetails = {
  id: number;
  name: string;
  biography: string;
  profile_path: string | null;
  birthday: string | null;
  known_for_department: string;
  gender: number;
};

/** Discover Kannada-original-language films, newest/popular first */
export async function discoverKannadaMovies(page = 1) {
  return tmdbFetch<TmdbPaged<TmdbMovieListItem>>('/discover/movie', {
    with_original_language: 'kn',
    sort_by: 'popularity.desc',
    include_adult: 'false',
    page,
  });
}

/** Discover Kannada films in a primary release date window (India region). */
export async function discoverKannadaByReleaseWindow(opts: {
  gte: string; // YYYY-MM-DD
  lte: string;
  page?: number;
  sortBy?: string;
}) {
  return tmdbFetch<TmdbPaged<TmdbMovieListItem>>('/discover/movie', {
    with_original_language: 'kn',
    include_adult: 'false',
    region: 'IN',
    sort_by: opts.sortBy ?? 'primary_release_date.desc',
    'primary_release_date.gte': opts.gte,
    'primary_release_date.lte': opts.lte,
    page: opts.page ?? 1,
  });
}

/** Pull every page for a date window (capped). */
export async function discoverAllKannadaInWindow(opts: {
  gte: string;
  lte: string;
  maxPages?: number;
}): Promise<TmdbMovieListItem[]> {
  const maxPages = opts.maxPages ?? 25;
  const first = await discoverKannadaByReleaseWindow({ gte: opts.gte, lte: opts.lte, page: 1 });
  const pages = Math.min(first.total_pages || 1, maxPages);
  const all = [...first.results];
  for (let page = 2; page <= pages; page++) {
    const data = await discoverKannadaByReleaseWindow({ gte: opts.gte, lte: opts.lte, page });
    all.push(...data.results);
    await new Promise((r) => setTimeout(r, 120));
  }
  // de-dupe by id
  const map = new Map<number, TmdbMovieListItem>();
  for (const m of all) map.set(m.id, m);
  return [...map.values()];
}

export async function getMovieDetails(tmdbId: number) {
  return tmdbFetch<TmdbMovieDetails>(`/movie/${tmdbId}`, { language: 'en-US' });
}

export async function getMovieDetailsKn(tmdbId: number) {
  return tmdbFetch<TmdbMovieDetails>(`/movie/${tmdbId}`, { language: 'kn-IN' });
}

export async function getMovieCredits(tmdbId: number) {
  return tmdbFetch<TmdbCredits>(`/movie/${tmdbId}/credits`);
}

export type TmdbVideo = {
  id: string;
  key: string;
  name: string;
  site: string;
  size: number;
  type: string;
  official: boolean;
  published_at?: string;
};

export async function getMovieVideos(tmdbId: number) {
  return tmdbFetch<{ id: number; results: TmdbVideo[] }>(`/movie/${tmdbId}/videos`, {
    language: 'en-US',
  });
}

/** Search TMDB by title; optional year + original language filter. */
export async function searchMovies(opts: {
  query: string;
  year?: number | null;
  language?: string;
  page?: number;
}) {
  return tmdbFetch<TmdbPaged<TmdbMovieListItem>>('/search/movie', {
    query: opts.query,
    year: opts.year ?? undefined,
    include_adult: 'false',
    language: opts.language ?? 'en-US',
    page: opts.page ?? 1,
  });
}

/** Best Kannada (or title) match from search results. */
export function pickSearchMatch(
  results: TmdbMovieListItem[],
  opts: { title: string; year?: number | null; preferKannada?: boolean } = { title: '' },
): TmdbMovieListItem | null {
  if (!results.length) return null;
  const preferKn = opts.preferKannada !== false;
  const year = opts.year ?? null;
  const titleNorm = opts.title.trim().toLowerCase();

  const scored = results.map((r) => {
    let score = 0;
    const rt = (r.title || '').toLowerCase();
    const ot = (r.original_title || '').toLowerCase();
    if (rt === titleNorm || ot === titleNorm) score += 50;
    else if (rt.includes(titleNorm) || titleNorm.includes(rt) || ot.includes(titleNorm)) score += 20;
    if (preferKn && r.original_language === 'kn') score += 40;
    if (year && r.release_date?.startsWith(String(year))) score += 30;
    else if (year && r.release_date) {
      const ry = Number(r.release_date.slice(0, 4));
      if (Number.isFinite(ry) && Math.abs(ry - year) <= 1) score += 10;
    }
    score += Math.min(10, (r.popularity || 0) / 10);
    return { r, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < 20) return null;
  return best.r;
}

/** Prefer official YouTube Trailer, then any Trailer, then Teaser. */
export function pickYoutubeTrailer(videos: TmdbVideo[]): TmdbVideo | null {
  const yt = videos.filter((v) => v.site === 'YouTube' && v.key);
  const officialTrailer = yt.find((v) => v.type === 'Trailer' && v.official);
  if (officialTrailer) return officialTrailer;
  const trailer = yt.find((v) => v.type === 'Trailer');
  if (trailer) return trailer;
  const teaser = yt.find((v) => v.type === 'Teaser');
  return teaser ?? null;
}

export function youtubeWatchUrl(key: string) {
  return `https://www.youtube.com/watch?v=${key}`;
}

export function youtubeEmbedUrl(key: string) {
  return `https://www.youtube-nocookie.com/embed/${key}`;
}

export function youtubeThumbUrl(key: string) {
  return `https://img.youtube.com/vi/${key}/hqdefault.jpg`;
}

/** TMDB release type: 2 = theatrical limited, 3 = theatrical */
export type TmdbCountryRelease = {
  iso_3166_1: string;
  release_dates: { certification: string; release_date: string; type: number; note?: string }[];
};

export async function getMovieReleaseDates(tmdbId: number) {
  return tmdbFetch<{ id: number; results: TmdbCountryRelease[] }>(`/movie/${tmdbId}/release_dates`);
}

/** Prefer India theatrical (type 2/3); fall back to primary release_date. */
export function pickIndiaTheatricalDate(
  releaseDates: TmdbCountryRelease[],
  primary?: string | null,
): { date: string | null; source: 'IN_theatrical' | 'primary' | null } {
  const india = releaseDates.find((r) => r.iso_3166_1 === 'IN');
  const theatrical = (india?.release_dates ?? [])
    .filter((d) => d.type === 2 || d.type === 3)
    .map((d) => d.release_date.slice(0, 10))
    .sort();
  if (theatrical.length) {
    return { date: theatrical[theatrical.length - 1]!, source: 'IN_theatrical' };
  }
  const primaryYmd = primary?.slice(0, 10) || null;
  if (primaryYmd && /^\d{4}-\d{2}-\d{2}$/.test(primaryYmd)) {
    return { date: primaryYmd, source: 'primary' };
  }
  return { date: null, source: null };
}

export async function getPersonDetails(tmdbId: number) {
  return tmdbFetch<TmdbPersonDetails>(`/person/${tmdbId}`, { language: 'en-US' });
}

export type TmdbPersonSearchItem = {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department: string;
  gender: number;
  popularity: number;
  known_for?: { title?: string; original_title?: string; original_language?: string; media_type?: string }[];
};

/** Search people; filter client-side for Kannada cinema known_for when needed. */
export async function searchPerson(opts: { query: string; page?: number }) {
  return tmdbFetch<TmdbPaged<TmdbPersonSearchItem>>('/search/person', {
    query: opts.query,
    include_adult: 'false',
    language: 'en-US',
    page: opts.page ?? 1,
  });
}

/** Prefer people whose known_for includes Kannada-language films. */
export function pickKannadaPersonMatch(
  results: TmdbPersonSearchItem[],
  name: string,
): TmdbPersonSearchItem | null {
  if (!results.length) return null;
  const n = name.trim().toLowerCase();
  const withKn = results.filter((p) =>
    (p.known_for ?? []).some(
      (k) => k.original_language === 'kn' || /kannada|sandalwood/i.test(`${k.title ?? ''} ${k.original_title ?? ''}`),
    ),
  );
  const pool = withKn.length ? withKn : results;
  const exact = pool.find((p) => p.name.toLowerCase() === n);
  if (exact) return exact;
  return pool[0] ?? null;
}

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || `item-${Date.now()}`;
}

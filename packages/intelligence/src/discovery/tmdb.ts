import type { PrismaClient } from '@prisma/client';

export type DiscoveredFilm = {
  title: string;
  alternateTitles: string[];
  tmdbId?: number;
  imdbId?: string | null;
  releaseDate?: string | null;
  originalLanguage?: string | null;
  overview?: string | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  discoveryUrl: string;
  sourceName: string;
  sourceType: string;
  discoverySnippet?: string | null;
  productionStatusHint?: string | null;
};

type TmdbListItem = {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  original_language: string;
};

type TmdbPaged = { page: number; results: TmdbListItem[]; total_pages: number };

const IMG = 'https://image.tmdb.org/t/p';

async function tmdbFetch<T>(pathname: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) throw new Error('TMDB_API_KEY missing');
  const url = new URL(`https://api.themoviedb.org/3${pathname}`);
  url.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${pathname} failed (${res.status})`);
  return res.json() as Promise<T>;
}

function img(path: string | null, size: 'w500' | 'w780' = 'w500') {
  return path ? `${IMG}/${size}${path}` : null;
}

/**
 * Strategy A — Structured databases (TMDB).
 * Discovers Kannada-language films whose release falls in the target month,
 * plus recent Kannada titles that may have updates (idempotent candidate insert).
 */
export async function discoverFromTmdb(opts: {
  targetYear: number;
  targetMonth: number;
  maxPages?: number;
}): Promise<DiscoveredFilm[]> {
  const { targetYear, targetMonth, maxPages = 20 } = opts;
  const month = String(targetMonth).padStart(2, '0');
  const gte = `${targetYear}-${month}-01`;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const lte = `${targetYear}-${month}-${String(lastDay).padStart(2, '0')}`;

  const films: DiscoveredFilm[] = [];
  const seen = new Set<number>();

  const pull = async (params: Record<string, string | number>) => {
    for (let page = 1; page <= maxPages; page++) {
      const data = await tmdbFetch<TmdbPaged>('/discover/movie', {
        with_original_language: 'kn',
        include_adult: 'false',
        region: 'IN',
        sort_by: 'primary_release_date.desc',
        page,
        ...params,
      });
      for (const m of data.results) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        films.push({
          title: m.title || m.original_title,
          alternateTitles: [m.original_title].filter((t) => t && t !== m.title),
          tmdbId: m.id,
          releaseDate: m.release_date || null,
          originalLanguage: m.original_language,
          overview: m.overview || null,
          posterUrl: img(m.poster_path),
          backdropUrl: img(m.backdrop_path, 'w780'),
          discoveryUrl: `https://www.themoviedb.org/movie/${m.id}`,
          sourceName: 'TMDB',
          sourceType: 'STRUCTURED_DATABASE',
        });
      }
      if (page >= data.total_pages) break;
      await new Promise((r) => setTimeout(r, 100));
    }
  };

  // Target month
  await pull({
    'primary_release_date.gte': gte,
    'primary_release_date.lte': lte,
  });

  // Previous month (catch late listings)
  const prev = targetMonth === 1 ? { y: targetYear - 1, m: 12 } : { y: targetYear, m: targetMonth - 1 };
  const prevLast = new Date(Date.UTC(prev.y, prev.m, 0)).getUTCDate();
  const pm = String(prev.m).padStart(2, '0');
  await pull({
    'primary_release_date.gte': `${prev.y}-${pm}-01`,
    'primary_release_date.lte': `${prev.y}-${pm}-${String(prevLast).padStart(2, '0')}`,
  });

  // Next month (upcoming)
  const next = targetMonth === 12 ? { y: targetYear + 1, m: 1 } : { y: targetYear, m: targetMonth + 1 };
  const nextLast = new Date(Date.UTC(next.y, next.m, 0)).getUTCDate();
  const nm = String(next.m).padStart(2, '0');
  await pull({
    'primary_release_date.gte': `${next.y}-${nm}-01`,
    'primary_release_date.lte': `${next.y}-${nm}-${String(nextLast).padStart(2, '0')}`,
  });

  // Rest of year for status updates
  await pull({
    'primary_release_date.gte': `${targetYear}-01-01`,
    'primary_release_date.lte': `${targetYear}-12-31`,
  });

  return films;
}

/** Ensure TMDB source row exists in registry. */
export async function ensureTmdbSource(prisma: PrismaClient) {
  const existing = await prisma.source.findFirst({
    where: { name: 'TMDB', type: 'STRUCTURED_DATABASE' },
  });
  if (existing) return existing;
  return prisma.source.create({
    data: {
      name: 'TMDB',
      url: 'https://www.themoviedb.org',
      type: 'STRUCTURED_DATABASE',
      priority: 4,
      reliability: 0.7,
      reliabilityScore: 0.7,
      official: false,
      verified: true,
      language: 'en',
      active: true,
      enabled: true,
      crawlAllowed: true,
    },
  });
}

/**
 * Strategy B — Industry publications (stub adapter).
 * Production uses configured NEWS_PUBLICATION sources; without crawl keys,
 * this records discovery intent without fabricating films.
 */
export async function discoverFromPublications(prisma: PrismaClient): Promise<{
  sourcesChecked: number;
  candidates: DiscoveredFilm[];
  errors: string[];
}> {
  const pubs = await prisma.source.findMany({
    where: {
      active: true,
      enabled: true,
      type: { in: ['NEWS_PUBLICATION', 'NEWS', 'PRESS'] },
    },
  });
  // Phase 1: do not scrape articles. Publications generate candidates only when
  // an approved fetch pipeline is configured. Return empty candidates.
  return { sourcesChecked: pubs.length, candidates: [], errors: [] };
}

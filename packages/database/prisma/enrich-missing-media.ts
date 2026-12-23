/**
 * Fill missing posters + YouTube trailers from open sources:
 *   Posters: Wikidata P18 → TMDB → Wikipedia pageimages → Google CSE (optional)
 *   Trailers: YouTube Data API only (no TMDB videos)
 *
 *   pnpm --filter @chitrapata/database enrich:media
 *   pnpm --filter @chitrapata/database enrich:media -- --limit=100
 *   pnpm --filter @chitrapata/database enrich:media -- --posters-only
 *   pnpm --filter @chitrapata/database enrich:media -- --trailers-only --year=2024
 *   pnpm --filter @chitrapata/database enrich:media -- --dry-run
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PrismaClient, VideoType } from '@prisma/client';
import {
  getMovieDetails,
  pickSearchMatch,
  searchMovies,
  tmdbImage,
  youtubeThumbUrl,
} from '../src/tmdb/client';
import { hasYoutubeSearch, searchYoutubeTrailer } from '../src/youtube/trailers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const UA =
  'ChitrapataMediaEnrich/1.0 (https://github.com/chitrapata; kannada-film-directory; contact: local-dev)';
const SPARQL = 'https://query.wikidata.org/sparql';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';

const prisma = new PrismaClient();

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!raw) return undefined;
  const n = Number(raw.split('=')[1]);
  return Number.isFinite(n) ? n : undefined;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function normTitle(s: string) {
  return s
    .normalize('NFKD')
    .replace(/[^\w\s]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function commonsThumb(fileUrl: string, width = 600): string {
  try {
    const u = new URL(fileUrl);
    if (!u.searchParams.has('width')) u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return fileUrl;
  }
}

/** Bulk: Kannada-language films with P18 image (and optional TMDB id). */
async function sparqlKannadaPosters(): Promise<
  Map<string, { image: string; year: number | null; tmdbId: number | null }>
> {
  const query = `
    SELECT ?itemLabel ?year ?image ?tmdb WHERE {
      ?item wdt:P31/wdt:P279* wd:Q11424 .
      { ?item wdt:P364 wd:Q33673 . } UNION { ?item wdt:P407 wd:Q33673 . }
      ?item wdt:P18 ?image .
      OPTIONAL { ?item wdt:P577 ?date . BIND(YEAR(?date) AS ?year) }
      OPTIONAL { ?item wdt:P4947 ?tmdb }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }
  `;
  const url = new URL(SPARQL);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  console.log('  Bulk Wikidata P18 fetch…');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      console.warn(`  Wikidata SPARQL failed (${res.status}) — continuing without bulk images`);
      return new Map();
    }
    const json = (await res.json()) as {
      results?: {
        bindings?: {
          itemLabel?: { value?: string };
          year?: { value?: string };
          image?: { value?: string };
          tmdb?: { value?: string };
        }[];
      };
    };
    const map = new Map<string, { image: string; year: number | null; tmdbId: number | null }>();
    for (const b of json.results?.bindings ?? []) {
      const title = b.itemLabel?.value?.trim();
      const image = b.image?.value;
      if (!title || !image || title.startsWith('Q')) continue;
      const year = b.year?.value ? Number(b.year.value) : null;
      const tmdbId = b.tmdb?.value ? Number(b.tmdb.value) : null;
      const key = `${normTitle(title)}|${year ?? ''}`;
      if (!map.has(key) && !map.has(normTitle(title))) {
        map.set(key, { image: commonsThumb(image), year, tmdbId: Number.isFinite(tmdbId) ? tmdbId : null });
        map.set(normTitle(title), {
          image: commonsThumb(image),
          year,
          tmdbId: Number.isFinite(tmdbId) ? tmdbId : null,
        });
      }
    }
    console.log(`  Wikidata images: ${map.size} keys`);
    return map;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  Wikidata SPARQL unavailable (${msg.slice(0, 80)}) — continuing`);
    return new Map();
  }
}

async function wikiPageImage(title: string): Promise<string | null> {
  const url = new URL(WIKI_API);
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', title);
  url.searchParams.set('prop', 'pageimages');
  url.searchParams.set('piprop', 'thumbnail');
  url.searchParams.set('pithumbsize', '600');
  url.searchParams.set('format', 'json');
  url.searchParams.set('redirects', '1');
  const res = await fetchWithTimeout(url);
  if (!res?.ok) return null;
  try {
    const json = (await res.json()) as {
      query?: { pages?: Record<string, { missing?: boolean; thumbnail?: { source?: string } }> };
    };
    const pages = Object.values(json.query?.pages ?? {});
    return pages.find((p) => !p.missing && p.thumbnail?.source)?.thumbnail?.source ?? null;
  } catch {
    return null;
  }
}

async function wikiSearchImage(title: string, year?: number | null): Promise<string | null> {
  const candidates = [
    year ? `${title} (${year} film)` : null,
    year ? `${title} (${year} Kannada film)` : null,
    `${title} (Kannada film)`,
    `${title} (film)`,
    title,
  ].filter(Boolean) as string[];

  for (const t of candidates) {
    const img = await wikiPageImage(t);
    if (img) return img;
    await sleep(60);
  }

  const searchUrl = new URL(WIKI_API);
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('list', 'search');
  searchUrl.searchParams.set('srsearch', `${title} Kannada film${year ? ` ${year}` : ''}`);
  searchUrl.searchParams.set('srlimit', '4');
  searchUrl.searchParams.set('format', 'json');
  const sres = await fetchWithTimeout(searchUrl);
  if (!sres?.ok) return null;
  try {
    const sjson = (await sres.json()) as { query?: { search?: { title: string }[] } };
    for (const hit of sjson.query?.search ?? []) {
      if (
        !/film|cinema|movie|kannada/i.test(hit.title) &&
        hit.title.toLowerCase() !== title.toLowerCase()
      ) {
        continue;
      }
      const img = await wikiPageImage(hit.title);
      if (img) return img;
      await sleep(60);
    }
  } catch {
    return null;
  }
  return null;
}

type CseImage = { link: string };

async function fetchWithTimeout(url: string | URL, ms = 15_000): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ fetch failed: ${msg.slice(0, 120)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function googleCseImage(title: string, year?: number | null): Promise<string | null> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return null;

  const q = `"${title}" ${year ?? ''} Kannada film poster`.replace(/\s+/g, ' ').trim();
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', q);
  url.searchParams.set('searchType', 'image');
  url.searchParams.set('num', '5');
  url.searchParams.set('imgSize', 'large');
  url.searchParams.set('safe', 'active');
  url.searchParams.set('gl', 'in');

  try {
    const res = await fetchWithTimeout(url);
    if (!res?.ok) return null;
    const json = (await res.json()) as { items?: CseImage[]; error?: { message?: string } };
    if (json.error?.message) {
      console.warn(`  ⚠ Google CSE: ${json.error.message}`);
      return null;
    }
    return json.items?.[0]?.link ?? null;
  } catch {
    return null;
  }
}

type MovieRow = {
  id: string;
  titleEn: string;
  year: number | null;
  tmdbId: number | null;
  posterUrl: string | null;
};

async function resolveTmdb(
  movie: MovieRow,
): Promise<{ tmdbId: number; poster: string | null; backdrop: string | null } | null> {
  if (movie.tmdbId) {
    try {
      const d = await getMovieDetails(movie.tmdbId);
      return {
        tmdbId: movie.tmdbId,
        poster: tmdbImage(d.poster_path, 'w500'),
        backdrop: tmdbImage(d.backdrop_path, 'w780'),
      };
    } catch {
      return { tmdbId: movie.tmdbId, poster: null, backdrop: null };
    }
  }
  try {
    const { results } = await searchMovies({ query: movie.titleEn, year: movie.year });
    const pick = pickSearchMatch(results ?? [], {
      title: movie.titleEn,
      year: movie.year,
      preferKannada: true,
    });
    if (!pick) return null;
    return {
      tmdbId: pick.id,
      poster: tmdbImage(pick.poster_path, 'w500'),
      backdrop: tmdbImage(pick.backdrop_path, 'w780'),
    };
  } catch {
    return null;
  }
}

async function main() {
  const dryRun = argFlag('dry-run');
  const postersOnly = argFlag('posters-only');
  const trailersOnly = argFlag('trailers-only');
  const limit = argNum('limit');
  const year = argNum('year');
  const doPosters = !trailersOnly;
  const doTrailers = !postersOnly;
  const hasGoogle = Boolean(process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim());
  const hasTmdb = Boolean(process.env.TMDB_API_KEY?.trim());

  console.log('Enrich missing media (posters + YouTube trailers)');
  console.log(
    `Sources: TMDB=${hasTmdb ? 'yes' : 'no'}, Wikipedia/Wikidata=yes, Google CSE=${hasGoogle ? 'yes' : 'no (set GOOGLE_CSE_*)'}`,
  );
  console.log(
    `Mode: ${dryRun ? 'dry-run' : 'apply'}${limit ? `, limit=${limit}` : ''}${year ? `, year=${year}` : ''}`,
  );

  const yearFilter = year != null ? { year } : {};

  const allMovies = await prisma.movie.findMany({
    where: { industry: 'KANNADA_CINEMA', ...yearFilter },
    select: {
      id: true,
      titleEn: true,
      year: true,
      tmdbId: true,
      posterUrl: true,
      videos: {
        where: { type: { in: [VideoType.TRAILER, VideoType.TEASER] } },
        select: { id: true },
        take: 1,
      },
    },
    orderBy: [{ year: 'desc' }, { titleEn: 'asc' }],
  });

  let needPoster = allMovies.filter((m) => !m.posterUrl);
  let needTrailer = allMovies.filter((m) => m.videos.length === 0);
  if (limit != null) {
    needPoster = needPoster.slice(0, limit);
    needTrailer = needTrailer.slice(0, limit);
  }

  console.log(
    `Catalog: ${allMovies.length} | missing posters: ${needPoster.length} | missing trailers: ${needTrailer.length}`,
  );

  const stats = {
    postersFilled: 0,
    postersBySource: {} as Record<string, number>,
    trailersFilled: 0,
    trailersBySource: {} as Record<string, number>,
    tmdbLinked: 0,
    stillMissingPoster: [] as { title: string; year: number | null }[],
    stillMissingTrailer: [] as { title: string; year: number | null }[],
  };

  const bump = (map: Record<string, number>, key: string) => {
    map[key] = (map[key] ?? 0) + 1;
  };

  // ── Posters ────────────────────────────────────────────────────────────
  if (doPosters && needPoster.length) {
    console.log(`\n── Posters (${needPoster.length}) ──`);
    const wdMap = await sparqlKannadaPosters();

    // Pass 1: Wikidata bulk match (instant)
    const remaining: MovieRow[] = [];
    for (const m of needPoster) {
      const hit =
        wdMap.get(`${normTitle(m.titleEn)}|${m.year ?? ''}`) ?? wdMap.get(normTitle(m.titleEn));
      if (hit?.image) {
        stats.postersFilled += 1;
        bump(stats.postersBySource, 'wikidata');
        console.log(`  ✓ [wikidata] ${m.titleEn} (${m.year ?? '?'})`);
        if (!dryRun) {
          const data: { posterUrl: string; tmdbId?: number } = { posterUrl: hit.image };
          if (hit.tmdbId && !m.tmdbId) {
            data.tmdbId = hit.tmdbId;
            stats.tmdbLinked += 1;
          }
          try {
            await prisma.movie.update({ where: { id: m.id }, data });
          } catch {
            await prisma.movie.update({ where: { id: m.id }, data: { posterUrl: hit.image } });
          }
        }
      } else {
        remaining.push(m);
      }
    }
    console.log(`  After Wikidata: ${stats.postersFilled} filled, ${remaining.length} still missing`);

    // Pass 2: TMDB (linked or search)
    const afterTmdb: MovieRow[] = [];
    for (const m of remaining) {
      if (!hasTmdb) {
        afterTmdb.push(m);
        continue;
      }
      const tmdb = await resolveTmdb(m);
      if (tmdb?.poster) {
        stats.postersFilled += 1;
        bump(stats.postersBySource, 'tmdb');
        console.log(`  ✓ [tmdb] ${m.titleEn} (${m.year ?? '?'})`);
        if (!dryRun) {
          try {
            await prisma.movie.update({
              where: { id: m.id },
              data: {
                posterUrl: tmdb.poster,
                ...(tmdb.backdrop ? { backdropUrl: tmdb.backdrop } : {}),
                ...(tmdb.tmdbId && !m.tmdbId ? { tmdbId: tmdb.tmdbId } : {}),
              },
            });
            if (tmdb.tmdbId && !m.tmdbId) stats.tmdbLinked += 1;
          } catch {
            await prisma.movie.update({
              where: { id: m.id },
              data: { posterUrl: tmdb.poster, ...(tmdb.backdrop ? { backdropUrl: tmdb.backdrop } : {}) },
            });
          }
        }
      } else {
        if (tmdb?.tmdbId && !m.tmdbId && !dryRun) {
          try {
            await prisma.movie.update({ where: { id: m.id }, data: { tmdbId: tmdb.tmdbId } });
            stats.tmdbLinked += 1;
            m.tmdbId = tmdb.tmdbId;
          } catch {
            /* conflict */
          }
        }
        afterTmdb.push(m);
      }
      await sleep(120);
    }
    console.log(`  After TMDB: ${stats.postersFilled} filled, ${afterTmdb.length} still missing`);

    // Pass 3: Wikipedia (slower — cap at 400 unless limit set)
    const wikiCap = limit ?? 400;
    const wikiList = afterTmdb.slice(0, wikiCap);
    const afterWiki = afterTmdb.slice(wikiCap);
    const googlePosterBudget = limit ?? 50;
    let googlePosterAttempts = 0;
    for (const m of wikiList) {
      try {
        const img = await wikiSearchImage(m.titleEn, m.year);
        if (img) {
          stats.postersFilled += 1;
          bump(stats.postersBySource, 'wikipedia');
          console.log(`  ✓ [wikipedia] ${m.titleEn} (${m.year ?? '?'})`);
          if (!dryRun) {
            await prisma.movie.update({ where: { id: m.id }, data: { posterUrl: img } });
          }
        } else if (hasGoogle && googlePosterAttempts < googlePosterBudget) {
          googlePosterAttempts += 1;
          const g = await googleCseImage(m.titleEn, m.year);
          if (g) {
            stats.postersFilled += 1;
            bump(stats.postersBySource, 'google_cse');
            console.log(`  ✓ [google] ${m.titleEn} (${m.year ?? '?'})`);
            if (!dryRun) {
              await prisma.movie.update({ where: { id: m.id }, data: { posterUrl: g } });
            }
          } else {
            stats.stillMissingPoster.push({ title: m.titleEn, year: m.year });
          }
        } else {
          stats.stillMissingPoster.push({ title: m.titleEn, year: m.year });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`  ⚠ skip poster ${m.titleEn}: ${msg.slice(0, 100)}`);
        stats.stillMissingPoster.push({ title: m.titleEn, year: m.year });
      }
      await sleep(100);
    }
    for (const m of afterWiki) {
      stats.stillMissingPoster.push({ title: m.titleEn, year: m.year });
    }
    if (afterWiki.length) {
      console.log(`  Skipped Wikipedia for ${afterWiki.length} titles (cap ${wikiCap}); re-run with --limit or no cap later`);
    }
  }

  // ── Trailers (YouTube Data API only) ───────────────────────────────────
  if (doTrailers && needTrailer.length) {
    console.log(`\n── Trailers via YouTube (${needTrailer.length}) ──`);
    if (!hasYoutubeSearch()) {
      console.warn(
        '  Skipping trailers: set YOUTUBE_API_KEY or GOOGLE_CSE_API_KEY (YouTube Data API v3 enabled).',
      );
      for (const m of needTrailer) {
        stats.stillMissingTrailer.push({ title: m.titleEn, year: m.year });
      }
    } else {
      // Recent titles first
      const ordered = [...needTrailer].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));

      for (const m of ordered) {
        const existing = await prisma.video.count({
          where: { movieId: m.id, type: { in: [VideoType.TRAILER, VideoType.TEASER] } },
        });
        if (existing > 0) continue;

        try {
          const hit = await searchYoutubeTrailer(m.titleEn, m.year);
          if (hit) {
            stats.trailersFilled += 1;
            bump(stats.trailersBySource, 'youtube');
            console.log(`  ✓ [youtube] ${m.titleEn} — ${hit.key}`);
            if (!dryRun) {
              await prisma.video.create({
                data: {
                  movieId: m.id,
                  titleEn: hit.title.slice(0, 200) || `${m.titleEn} Trailer`,
                  type: VideoType.TRAILER,
                  url: hit.url,
                  thumbnailUrl: youtubeThumbUrl(hit.key),
                },
              });
              const fresh = await prisma.movie.findUnique({
                where: { id: m.id },
                select: { posterUrl: true },
              });
              if (!fresh?.posterUrl) {
                await prisma.movie.update({
                  where: { id: m.id },
                  data: { posterUrl: youtubeThumbUrl(hit.key) },
                });
                stats.postersFilled += 1;
                bump(stats.postersBySource, 'youtube_thumb');
              }
            }
          } else {
            stats.stillMissingTrailer.push({ title: m.titleEn, year: m.year });
            if (stats.stillMissingTrailer.length <= 20 || stats.stillMissingTrailer.length % 100 === 0) {
              console.log(`  · no YouTube hit — ${m.titleEn} (${m.year ?? '?'})`);
            }
          }
          await sleep(250);
        } catch (e) {
          const err = e as Error & { code?: string };
          if (err.code === 'YOUTUBE_QUOTA' || /YOUTUBE_QUOTA/i.test(err.message)) {
            console.warn('\n⚠ YouTube API quota exhausted — stopping trailer pass.');
            for (const rest of ordered.slice(ordered.indexOf(m))) {
              stats.stillMissingTrailer.push({ title: rest.titleEn, year: rest.year });
            }
            break;
          }
          console.warn(`  ⚠ ${m.titleEn}: ${err.message?.slice(0, 100)}`);
          stats.stillMissingTrailer.push({ title: m.titleEn, year: m.year });
          await sleep(400);
        }
      }
    }
  }

  const report = {
    at: new Date().toISOString(),
    dryRun,
    hasTmdb,
    hasGoogle,
    year: year ?? null,
    stats: {
      postersFilled: stats.postersFilled,
      postersBySource: stats.postersBySource,
      trailersFilled: stats.trailersFilled,
      trailersBySource: stats.trailersBySource,
      tmdbLinked: stats.tmdbLinked,
      stillMissingPosterCount: stats.stillMissingPoster.length,
      stillMissingTrailerCount: stats.stillMissingTrailer.length,
    },
    sampleMissingPosters: stats.stillMissingPoster.slice(0, 50),
    sampleMissingTrailers: stats.stillMissingTrailer.slice(0, 50),
  };

  const outPath = path.resolve(__dirname, '../../../docs/missing-media-enrichment.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n── Summary ──');
  console.log(`Posters filled: ${stats.postersFilled}`, stats.postersBySource);
  console.log(`Trailers filled: ${stats.trailersFilled}`, stats.trailersBySource);
  console.log(`TMDB ids linked: ${stats.tmdbLinked}`);
  console.log(`Still missing posters: ${stats.stillMissingPoster.length}`);
  console.log(`Still missing trailers: ${stats.stillMissingTrailer.length}`);
  console.log(`Report: ${outPath}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

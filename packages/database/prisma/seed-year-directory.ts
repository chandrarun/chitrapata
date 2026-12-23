/**
 * Full Kannada cinema directory from talkie era (1934) to current year.
 * Primary: Wikidata SPARQL (bulk). Enrich: TMDB for recent decades.
 * Wikipedia categories used for recent years only (optional).
 *
 *   pnpm --filter @chitrapata/database seed:year-directory -- --all
 *   pnpm --filter @chitrapata/database seed:year-directory -- --from=1934 --to=2026
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { MovieStatus, PrismaClient } from '@prisma/client';
import {
  buildOpenYearDirectory,
  mergeDirectoryFilms,
  type DirectoryFilm,
} from '../../intelligence/src/discovery/yearDirectory.ts';
import {
  discoverAllKannadaInWindow,
  getMovieDetails,
  requireTmdbKey,
  slugify,
  tmdbImage,
} from '../src/tmdb/client.ts';

/** First Kannada talkie — Sati Sulochana (3 Mar 1934). */
export const KANNADA_CINEMA_START_YEAR = 1934;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();
const SPARQL = 'https://query.wikidata.org/sparql';
const UA = 'ChitrapataCinemaIntelligence/0.1 (full-year-directory)';

function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function hasFlag(name: string) {
  return process.argv.includes(`--${name}`);
}

async function sparqlAllKannadaFilms(fromYear: number, toYear: number): Promise<DirectoryFilm[]> {
  const query = `
SELECT ?item ?itemLabel ?itemLabelKn ?date ?tmdb ?imdb WHERE {
  ?item wdt:P31/wdt:P279* wd:Q11424.
  { ?item wdt:P364 wd:Q33673. } UNION { ?item wdt:P407 wd:Q33673. }
  ?item wdt:P577 ?date.
  FILTER (YEAR(?date) >= ${fromYear} && YEAR(?date) <= ${toYear})
  OPTIONAL { ?item wdt:P4947 ?tmdb. }
  OPTIONAL { ?item wdt:P345 ?imdb. }
  OPTIONAL {
    ?item rdfs:label ?itemLabelKn.
    FILTER (LANG(?itemLabelKn) = "kn")
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY ?date ?itemLabel`;

  const url = new URL(SPARQL);
  url.searchParams.set('format', 'json');
  url.searchParams.set('query', query);
  const res = await fetch(url, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
  });
  if (!res.ok) throw new Error(`Wikidata bulk failed (${res.status})`);
  const json = (await res.json()) as {
    results: { bindings: Record<string, { value: string }>[] };
  };

  const byId = new Map<string, DirectoryFilm>();
  for (const b of json.results.bindings) {
    const id = (b.item?.value ?? '').split('/').pop();
    if (!id) continue;
    const dateRaw = b.date?.value;
    const date = dateRaw?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const year = date ? Number(date.slice(0, 4)) : NaN;
    if (!Number.isFinite(year)) continue;
    const title = b.itemLabel?.value?.trim();
    if (!title || /^Q\d+$/.test(title)) continue;
    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, {
        title,
        titleKn: b.itemLabelKn?.value ?? null,
        releaseDate: date,
        year,
        month: date ? Number(date.slice(5, 7)) : null,
        wikidataId: id,
        tmdbId: b.tmdb?.value ? Number(b.tmdb.value) : null,
        imdbId: b.imdb?.value ?? null,
        sources: ['Wikidata'],
      });
    } else if (date && (!existing.releaseDate || date < existing.releaseDate)) {
      existing.releaseDate = date;
      existing.year = year;
      existing.month = Number(date.slice(5, 7));
    }
  }
  return [...byId.values()];
}

async function ensureUniqueSlug(base: string) {
  let slug = slugify(base) || `film-${Date.now()}`;
  if (!(await prisma.movie.findUnique({ where: { slug } }))) return slug;
  for (let i = 2; i < 80; i++) {
    const c = `${slug}-${i}`;
    if (!(await prisma.movie.findUnique({ where: { slug: c } }))) return c;
  }
  return `${slug}-${Date.now()}`;
}

async function ensureSources() {
  for (const s of [
    { name: 'Wikidata', url: 'https://www.wikidata.org', type: 'STRUCTURED_DATABASE' as const, score: 0.65 },
    { name: 'Wikipedia', url: 'https://en.wikipedia.org', type: 'DISCOVERY_ONLY' as const, score: 0.5 },
    { name: 'TMDB', url: 'https://www.themoviedb.org', type: 'STRUCTURED_DATABASE' as const, score: 0.7 },
  ]) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (!existing) {
      await prisma.source.create({
        data: {
          name: s.name,
          url: s.url,
          type: s.type,
          priority: s.type === 'DISCOVERY_ONLY' ? 5 : 4,
          reliability: s.score,
          reliabilityScore: s.score,
          official: false,
          verified: true,
          crawlAllowed: true,
          active: true,
          enabled: true,
        },
      });
    }
  }
}

async function findExisting(film: DirectoryFilm) {
  if (film.tmdbId) {
    const byTmdb = await prisma.movie.findUnique({ where: { tmdbId: film.tmdbId } });
    if (byTmdb) return byTmdb;
  }
  if (film.imdbId) {
    const byImdb = await prisma.movie.findFirst({ where: { imdbId: film.imdbId } });
    if (byImdb) return byImdb;
  }
  return prisma.movie.findFirst({
    where: {
      titleEn: { equals: film.title, mode: 'insensitive' },
      OR: [{ year: film.year }, { year: null }],
    },
  });
}

function statusForDate(date: Date | null, year: number): MovieStatus {
  const today = new Date();
  if (date && !Number.isNaN(date.getTime())) {
    return date <= today ? MovieStatus.RELEASED : MovieStatus.READY;
  }
  if (year < today.getFullYear()) return MovieStatus.RELEASED;
  if (year > today.getFullYear()) return MovieStatus.ANNOUNCED;
  return MovieStatus.READY;
}

async function upsertFilm(
  film: DirectoryFilm,
  sourceIds: Record<string, string | undefined>,
  enrichTmdb: boolean,
) {
  const existing = await findExisting(film);
  const structured = film.sources.some((s) => s === 'Wikidata' || s === 'TMDB');
  if (!existing && !structured) {
    return { movie: null, created: false, skipped: true as const };
  }

  const hasCanonical = Boolean(existing?.verifiedReleaseDate);
  let releaseDate: Date | null = existing?.releaseDate ?? null;
  const claimed = film.releaseDate ? new Date(film.releaseDate) : null;
  if (!hasCanonical && claimed && !Number.isNaN(claimed.getTime()) && !releaseDate) {
    releaseDate = claimed;
  }

  let posterUrl = existing?.posterUrl ?? null;
  let synopsisEn = existing?.synopsisEn ?? null;
  let tmdbId = existing?.tmdbId ?? film.tmdbId ?? null;
  let imdbId = existing?.imdbId ?? film.imdbId ?? null;
  let runtimeMinutes = existing?.runtimeMinutes ?? null;

  if (enrichTmdb && tmdbId && process.env.TMDB_API_KEY?.trim()) {
    try {
      const details = await getMovieDetails(tmdbId);
      if (!details.original_language || details.original_language === 'kn') {
        posterUrl = tmdbImage(details.poster_path, 'w500') ?? posterUrl;
        synopsisEn = details.overview || synopsisEn;
        imdbId = details.imdb_id || imdbId;
        runtimeMinutes = details.runtime ?? runtimeMinutes;
        if (!hasCanonical && !releaseDate && details.release_date) {
          const d = new Date(details.release_date);
          if (!Number.isNaN(d.getTime())) releaseDate = d;
        }
        film.sources = [...new Set([...film.sources, 'TMDB'])];
      }
      await new Promise((r) => setTimeout(r, 100));
    } catch {
      /* optional */
    }
  }

  const year =
    releaseDate && !Number.isNaN(releaseDate.getTime())
      ? releaseDate.getUTCFullYear()
      : film.year;

  const slug = existing?.slug ?? (await ensureUniqueSlug(`${film.title}-${year}`));
  const status = existing?.status ?? statusForDate(releaseDate, year);

  const data = {
    slug,
    tmdbId: tmdbId ?? undefined,
    imdbId: imdbId ?? undefined,
    titleEn: existing?.titleEn ?? film.title,
    titleKn: existing?.titleKn ?? film.titleKn ?? null,
    synopsisEn,
    posterUrl,
    releaseDate: hasCanonical ? existing!.releaseDate : releaseDate,
    year,
    language: 'kn' as const,
    industry: 'KANNADA_CINEMA' as const,
    status,
    runtimeMinutes,
    isDemo: false,
    verificationStatus:
      existing?.verificationStatus === 'CONFIRMED' ? ('CONFIRMED' as const) : ('REPORTED' as const),
  };

  const movie = existing
    ? await prisma.movie.update({ where: { id: existing.id }, data })
    : await prisma.movie.create({ data });

  for (const srcName of film.sources) {
    await prisma.evidence
      .create({
        data: {
          entityType: 'Movie',
          entityId: movie.id,
          fieldName: 'releaseDate',
          oldValue: existing?.releaseDate?.toISOString().slice(0, 10) ?? null,
          proposedValue: film.releaseDate ?? String(year),
          sourceId: sourceIds[srcName],
          sourceUrl:
            srcName === 'Wikidata' && film.wikidataId
              ? `https://www.wikidata.org/wiki/${film.wikidataId}`
              : tmdbId
                ? `https://www.themoviedb.org/movie/${tmdbId}`
                : undefined,
          evidenceText: `Full directory ${year}: ${srcName}`,
          evidenceHash: `full-dir-${year}-${movie.id}-${srcName}-${film.releaseDate ?? year}`,
          sourcePriority: 4,
          confidenceScore: srcName === 'TMDB' ? 0.7 : 0.65,
          verificationStatus: 'REPORTED',
        },
      })
      .catch(() => undefined);
  }

  return { movie, created: !existing, skipped: false as const };
}

async function tmdbFilmsForYear(year: number): Promise<DirectoryFilm[]> {
  if (!process.env.TMDB_API_KEY?.trim()) return [];
  const list = await discoverAllKannadaInWindow({
    gte: `${year}-01-01`,
    lte: `${year}-12-31`,
    maxPages: year >= 2015 ? 15 : 5,
  });
  return list.map((m) => ({
    title: m.title || m.original_title,
    releaseDate: m.release_date?.slice(0, 10) || null,
    year,
    month: m.release_date ? Number(m.release_date.slice(5, 7)) : null,
    tmdbId: m.id,
    sources: ['TMDB'],
  }));
}

async function main() {
  const current = new Date().getFullYear();
  const all = hasFlag('all');
  const single = argNum('year');
  const from = all
    ? KANNADA_CINEMA_START_YEAR
    : (argNum('from') ?? single ?? KANNADA_CINEMA_START_YEAR);
  const to = all ? current : (argNum('to') ?? single ?? current);
  const start = Math.max(KANNADA_CINEMA_START_YEAR, Math.min(from, to));
  const end = Math.min(current + 1, Math.max(from, to));
  const enrichDetails = !hasFlag('fast');
  const tmdbFrom = argNum('tmdb-from') ?? 2000;

  try {
    requireTmdbKey();
  } catch {
    console.warn('TMDB_API_KEY missing — Wikidata-only import');
  }

  await ensureSources();
  const sources = await prisma.source.findMany({
    where: { name: { in: ['Wikidata', 'Wikipedia', 'TMDB'] } },
  });
  const sourceIds = Object.fromEntries(sources.map((s) => [s.name, s.id]));

  console.log(`Kannada cinema talkie era starts ${KANNADA_CINEMA_START_YEAR} (Sati Sulochana).`);
  console.log(`Building directory ${start}–${end}…`);
  console.log(`TMDB discover from ${tmdbFrom}+; detail enrich: ${enrichDetails ? 'on' : 'off (--fast)'}`);

  console.log('\nBulk Wikidata fetch…');
  let wdFilms: DirectoryFilm[] = [];
  try {
    wdFilms = await sparqlAllKannadaFilms(start, end);
    console.log(`  Wikidata: ${wdFilms.length} films`);
  } catch (e) {
    console.warn('  Wikidata bulk failed, falling back year-by-year:', e instanceof Error ? e.message : e);
  }

  // Group Wikidata by year
  const byYear = new Map<number, DirectoryFilm[]>();
  for (const f of wdFilms) {
    const list = byYear.get(f.year) ?? [];
    list.push(f);
    byYear.set(f.year, list);
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (let y = start; y <= end; y++) {
    process.stdout.write(`\n── ${y} `);
    let films = byYear.get(y) ?? [];

    // Recent years: merge Wikipedia categories + TMDB
    if (y >= 2010) {
      try {
        const open = await buildOpenYearDirectory(y);
        films = mergeDirectoryFilms([films, open.films]);
      } catch {
        /* optional */
      }
    }

    if (y >= tmdbFrom && process.env.TMDB_API_KEY?.trim()) {
      try {
        const tmdb = await tmdbFilmsForYear(y);
        films = mergeDirectoryFilms([films, tmdb]);
      } catch (e) {
        console.warn(`TMDB ${y}:`, e instanceof Error ? e.message : e);
      }
    }

    console.log(`(${films.length} titles)`);
    let yCreated = 0;
    let yUpdated = 0;
    for (const film of films) {
      try {
        const result = await upsertFilm(film, sourceIds, enrichDetails && Boolean(film.tmdbId));
        if (result.skipped) {
          skipped += 1;
          continue;
        }
        if (result.created) {
          created += 1;
          yCreated += 1;
        } else {
          updated += 1;
          yUpdated += 1;
        }
      } catch (e) {
        console.error(`  ✗ ${film.title}:`, e instanceof Error ? e.message : e);
      }
    }
    console.log(`  +${yCreated} ~${yUpdated}`);
    await new Promise((r) => setTimeout(r, 200));
  }

  // Persist start year config for UI/API
  await prisma.intelligenceConfig.upsert({
    where: { key: 'kannada_cinema_start_year' },
    create: {
      key: 'kannada_cinema_start_year',
      value: { year: KANNADA_CINEMA_START_YEAR, source: 'Sati Sulochana (1934-03-03)' },
    },
    update: {
      value: { year: KANNADA_CINEMA_START_YEAR, source: 'Sati Sulochana (1934-03-03)' },
    },
  });

  const counts = await prisma.movie.groupBy({
    by: ['year'],
    where: { industry: 'KANNADA_CINEMA', year: { not: null } },
    _count: true,
    orderBy: { year: 'asc' },
  });

  console.log(`\nDone. Created ${created}, updated ${updated}, skipped ${skipped}.`);
  console.log(`Years with films: ${counts.length}`);
  console.log(
    `Span: ${counts[0]?.year ?? '—'} → ${counts[counts.length - 1]?.year ?? '—'} (total ${counts.reduce((s, c) => s + c._count, 0)})`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/**
 * Sync Kannada cinema releases from TMDB for recent/current months.
 * Pulls all discover pages for each date window and enriches cast/crew/posters.
 *
 * Usage:
 *   pnpm --filter @chitrapata/database sync:releases
 *   pnpm --filter @chitrapata/database sync:releases -- --months=3
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  MovieStatus,
  PersonProfession,
  PrismaClient,
  type Prisma,
} from '@prisma/client';
import {
  discoverAllKannadaInWindow,
  getMovieCredits,
  getMovieDetails,
  getMovieDetailsKn,
  getPersonDetails,
  requireTmdbKey,
  slugify,
  tmdbImage,
  type TmdbCast,
  type TmdbCrew,
} from '../src/tmdb/client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

const TIMELINE: MovieStatus[] = [
  MovieStatus.ANNOUNCED,
  MovieStatus.PRE_PRODUCTION,
  MovieStatus.SHOOTING,
  MovieStatus.SHOOTING_COMPLETED,
  MovieStatus.POST_PRODUCTION,
  MovieStatus.READY,
  MovieStatus.RELEASED,
  MovieStatus.THEATRICAL,
  MovieStatus.OTT,
];

function monthWindows(center: Date, monthsBack: number, monthsForward: number) {
  const windows: { gte: string; lte: string; label: string }[] = [];
  for (let offset = -monthsBack; offset <= monthsForward; offset++) {
    const d = new Date(Date.UTC(center.getUTCFullYear(), center.getUTCMonth() + offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    windows.push({
      gte: `${y}-${mm}-01`,
      lte: `${y}-${mm}-${String(last).padStart(2, '0')}`,
      label: `${y}-${mm}`,
    });
  }
  return windows;
}

function mapStatus(tmdbStatus: string, releaseDate?: string | null): MovieStatus {
  const today = new Date();
  const released = releaseDate ? new Date(releaseDate) : null;
  const normalized = tmdbStatus.toLowerCase();
  if (normalized.includes('rumored')) return MovieStatus.ANNOUNCED;
  if (normalized.includes('planned')) return MovieStatus.PRE_PRODUCTION;
  if (normalized.includes('post')) return MovieStatus.POST_PRODUCTION;
  if (normalized.includes('production')) return MovieStatus.SHOOTING;
  if (released && !Number.isNaN(released.getTime()) && released > today) return MovieStatus.READY;
  if (normalized.includes('released') || (released && released <= today)) return MovieStatus.RELEASED;
  return MovieStatus.ANNOUNCED;
}

function mapJob(job: string, gender: number): PersonProfession {
  const j = job.toLowerCase();
  if (j.includes('director') && !j.includes('art') && !j.includes('photo')) return PersonProfession.DIRECTOR;
  if (j.includes('writer') || j.includes('screenplay') || j.includes('story')) return PersonProfession.WRITER;
  if (j.includes('producer')) return PersonProfession.PRODUCER;
  if (j.includes('director of photography') || j.includes('cinematograph')) return PersonProfession.CINEMATOGRAPHER;
  if (j.includes('editor')) return PersonProfession.EDITOR;
  if (j.includes('music') || j.includes('composer')) return PersonProfession.MUSIC_DIRECTOR;
  if (gender === 1) return PersonProfession.ACTRESS;
  if (gender === 2) return PersonProfession.ACTOR;
  return PersonProfession.OTHER_TECHNICIAN;
}

async function ensureUniqueSlug(base: string) {
  let slug = slugify(base) || `tmdb-${Date.now()}`;
  if (!(await prisma.movie.findUnique({ where: { slug } }))) return slug;
  for (let i = 2; i < 80; i++) {
    const c = `${slug}-${i}`;
    if (!(await prisma.movie.findUnique({ where: { slug: c } }))) return c;
  }
  return `${slug}-${Date.now()}`;
}

async function upsertPersonCast(member: TmdbCast) {
  const existing = await prisma.person.findUnique({ where: { tmdbId: member.id } });
  const profession = member.gender === 1 ? PersonProfession.ACTRESS : PersonProfession.ACTOR;
  const portraitUrl = tmdbImage(member.profile_path, 'w500');
  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: { nameEn: member.name, portraitUrl: portraitUrl ?? existing.portraitUrl, isDemo: false },
    });
    return existing.id;
  }
  let slug = slugify(member.name) || `person-${member.id}`;
  if (await prisma.person.findUnique({ where: { slug } })) slug = `${slug}-${member.id}`;
  const person = await prisma.person.create({
    data: {
      tmdbId: member.id,
      slug,
      nameEn: member.name,
      portraitUrl,
      isDemo: false,
      roles: { create: [{ profession, isPrimary: true }] },
    },
  });
  return person.id;
}

async function upsertPersonCrew(member: TmdbCrew) {
  const existing = await prisma.person.findUnique({ where: { tmdbId: member.id } });
  const profession = mapJob(member.job, member.gender);
  const portraitUrl = tmdbImage(member.profile_path, 'w500');
  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: { nameEn: member.name, portraitUrl: portraitUrl ?? existing.portraitUrl, isDemo: false },
    });
    return existing.id;
  }
  let bioEn: string | undefined;
  try {
    bioEn = (await getPersonDetails(member.id)).biography || undefined;
  } catch {
    /* optional */
  }
  let slug = slugify(member.name) || `person-${member.id}`;
  if (await prisma.person.findUnique({ where: { slug } })) slug = `${slug}-${member.id}`;
  const person = await prisma.person.create({
    data: {
      tmdbId: member.id,
      slug,
      nameEn: member.name,
      bioEn,
      portraitUrl,
      isDemo: false,
      roles: { create: [{ profession, isPrimary: true }] },
    },
  });
  return person.id;
}

async function upsertGenre(name: string) {
  const slug = slugify(name);
  return prisma.genre.upsert({
    where: { slug },
    create: { slug, nameEn: name },
    update: { nameEn: name },
  });
}

async function importMovie(tmdbId: number, featured: boolean) {
  const [en, kn, credits] = await Promise.all([
    getMovieDetails(tmdbId),
    getMovieDetailsKn(tmdbId).catch(() => null),
    getMovieCredits(tmdbId),
  ]);

  if (en.original_language && en.original_language !== 'kn') {
    return { skipped: true as const, reason: `lang=${en.original_language}` };
  }

  const status = mapStatus(en.status, en.release_date);
  const claimedRelease = en.release_date ? new Date(en.release_date) : null;
  const year =
    claimedRelease && !Number.isNaN(claimedRelease.getTime())
      ? claimedRelease.getFullYear()
      : null;
  const existing = await prisma.movie.findUnique({ where: { tmdbId } });
  const slug = existing?.slug ?? (await ensureUniqueSlug(`${en.title}-${en.id}`));

  const titleKn =
    kn?.title && kn.title !== en.title
      ? kn.title
      : kn?.original_title && /[\u0C80-\u0CFF]/.test(kn.original_title)
        ? kn.original_title
        : /[\u0C80-\u0CFF]/.test(en.original_title)
          ? en.original_title
          : null;

  // Chitrapata owns canonical release date. TMDB is evidence-only.
  // Never write verifiedReleaseDate from TMDB. Only fill provisional releaseDate when empty,
  // or leave conflicting claims for the intelligence agent to propose.
  const hasCanonical = Boolean(existing?.verifiedReleaseDate);
  const provisionalEmpty = !existing?.releaseDate;
  const claimedYmd =
    claimedRelease && !Number.isNaN(claimedRelease.getTime())
      ? claimedRelease.toISOString().slice(0, 10)
      : null;
  const existingProvisional = existing?.releaseDate
    ? existing.releaseDate.toISOString().slice(0, 10)
    : null;

  let nextReleaseDate = existing?.releaseDate ?? null;
  if (!hasCanonical && provisionalEmpty && claimedRelease && !Number.isNaN(claimedRelease.getTime())) {
    nextReleaseDate = claimedRelease;
  } else if (
    !hasCanonical &&
    claimedYmd &&
    existingProvisional &&
    claimedYmd !== existingProvisional
  ) {
    // Keep existing provisional; agent will create a proposal on next run
    nextReleaseDate = existing!.releaseDate;
  }

  const data: Prisma.MovieUncheckedCreateInput = {
    slug,
    tmdbId,
    imdbId: en.imdb_id || null,
    titleEn: en.title || en.original_title,
    titleKn,
    synopsisEn: en.overview || null,
    synopsisKn:
      kn?.overview && kn.overview.trim() && kn.overview !== en.overview ? kn.overview : null,
    posterUrl: tmdbImage(en.poster_path, 'w500'),
    backdropUrl: tmdbImage(en.backdrop_path, 'w780'),
    status,
    runtimeMinutes: en.runtime ?? null,
    releaseDate: nextReleaseDate,
    // never set verifiedReleaseDate from TMDB
    expectedRelease:
      status === MovieStatus.READY && nextReleaseDate && nextReleaseDate > new Date()
        ? nextReleaseDate
        : existing?.expectedRelease ?? null,
    language: 'kn',
    industry: 'KANNADA_CINEMA',
    verificationStatus: existing?.verificationStatus === 'CONFIRMED' ? 'CONFIRMED' : 'REPORTED',
    year: year ?? existing?.year ?? null,
    rating: en.vote_average ? Number(en.vote_average.toFixed(1)) : null,
    isDemo: false,
    featured: featured || existing?.featured || false,
  };

  const movie = existing
    ? await prisma.movie.update({ where: { id: existing.id }, data })
    : await prisma.movie.create({ data });

  await prisma.movieGenre.deleteMany({ where: { movieId: movie.id } });
  for (const g of en.genres ?? []) {
    const genre = await upsertGenre(g.name);
    await prisma.movieGenre.create({ data: { movieId: movie.id, genreId: genre.id } });
  }

  await prisma.productionTimelineItem.deleteMany({ where: { movieId: movie.id } });
  const statusIdx = TIMELINE.indexOf(status);
  await prisma.productionTimelineItem.createMany({
    data: TIMELINE.map((s, i) => ({
      movieId: movie.id,
      status: s,
      completed: i <= Math.max(statusIdx, 0),
      sortOrder: i,
      occurredAt: i === statusIdx && nextReleaseDate ? nextReleaseDate : null,
    })),
  });

  // Evidence: TMDB claim — never treated as canonical
  if (claimedYmd) {
    const source =
      (await prisma.source.findFirst({ where: { name: 'TMDB', type: 'STRUCTURED_DATABASE' } })) ??
      (await prisma.source.findFirst({ where: { name: { contains: 'TMDB' } } }));
    await prisma.evidence.create({
      data: {
        entityType: 'Movie',
        entityId: movie.id,
        fieldName: 'releaseDate',
        oldValue: existingProvisional,
        proposedValue: claimedYmd,
        sourceId: source?.id,
        sourceUrl: `https://www.themoviedb.org/movie/${tmdbId}`,
        evidenceText: `TMDB primary_release_date=${en.release_date} (evidence only; Chitrapata owns canonical)`,
        evidenceHash: `tmdb-release-${tmdbId}-${claimedYmd}`,
        sourcePriority: 4,
        confidenceScore: 0.7,
        verificationStatus: 'REPORTED',
      },
    }).catch(() => undefined);
  }

  await prisma.movieCast.deleteMany({ where: { movieId: movie.id } });
  for (const [i, member] of (credits.cast ?? []).slice(0, 10).entries()) {
    const personId = await upsertPersonCast(member);
    await prisma.movieCast.create({
      data: { movieId: movie.id, personId, character: member.character || null, billing: i },
    });
  }

  await prisma.movieCrew.deleteMany({ where: { movieId: movie.id } });
  const wanted = new Set([
    'Director',
    'Screenplay',
    'Writer',
    'Story',
    'Producer',
    'Executive Producer',
    'Director of Photography',
    'Editor',
    'Original Music Composer',
    'Music',
  ]);
  const seen = new Set<string>();
  for (const member of (credits.crew ?? []).filter((c) => wanted.has(c.job)).slice(0, 12)) {
    const key = `${member.id}:${member.job}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const personId = await upsertPersonCrew(member);
    await prisma.movieCrew.create({
      data: {
        movieId: movie.id,
        personId,
        role: mapJob(member.job, member.gender),
        credit: member.job,
      },
    });
  }

  return { skipped: false as const, movie, created: !existing };
}

async function discoverIndiaReleases(gte: string, lte: string, maxPages = 8) {
  const key = process.env.TMDB_API_KEY!.trim();
  const all: { id: number; title: string; release_date: string; original_language: string }[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const u = new URL('https://api.themoviedb.org/3/discover/movie');
    u.searchParams.set('api_key', key);
    u.searchParams.set('with_origin_country', 'IN');
    u.searchParams.set('region', 'IN');
    u.searchParams.set('include_adult', 'false');
    u.searchParams.set('primary_release_date.gte', gte);
    u.searchParams.set('primary_release_date.lte', lte);
    u.searchParams.set('sort_by', 'primary_release_date.desc');
    u.searchParams.set('page', String(page));
    const j = (await (await fetch(u)).json()) as {
      total_pages: number;
      results: { id: number; title: string; release_date: string; original_language: string }[];
    };
    all.push(...(j.results ?? []));
    if (page >= (j.total_pages || 1)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return all;
}

async function main() {
  requireTmdbKey();
  const monthsArg = Number(process.argv.find((a) => a.startsWith('--months='))?.split('=')[1] ?? 2);
  const monthsBack = Math.min(Math.max(monthsArg, 1), 6);
  const now = new Date();

  const windows = [...monthWindows(now, monthsBack, 1)];
  const unique = new Map(windows.map((w) => [w.label, w]));

  console.log('Syncing Kannada releases from TMDB (internet)…');
  console.log(`Windows: ${[...unique.keys()].join(', ')}`);

  const ids = new Map<number, { title: string; release_date: string }>();
  for (const w of unique.values()) {
    const list = await discoverAllKannadaInWindow({ gte: w.gte, lte: w.lte, maxPages: 30 });
    console.log(`  ${w.label} (kn): ${list.length} titles`);
    for (const m of list) {
      ids.set(m.id, { title: m.title || m.original_title, release_date: m.release_date });
    }

    // Catch India-origin titles that may be Kannada but mis-tagged in discover filters
    const india = await discoverIndiaReleases(w.gte, w.lte, 6);
    let rescued = 0;
    for (const m of india) {
      if (ids.has(m.id)) continue;
      if (m.original_language === 'kn') {
        ids.set(m.id, { title: m.title, release_date: m.release_date });
        rescued += 1;
        continue;
      }
      // Spot-check non-kn for spoken Kannada via details (limited)
      if (rescued < 15 && ['te', 'ta', 'ml', 'hi', ''].includes(m.original_language)) {
        try {
          const details = await getMovieDetails(m.id);
          const spoken = (details as { spoken_languages?: { iso_639_1: string }[] }).spoken_languages ?? [];
          if (spoken.some((s) => s.iso_639_1 === 'kn') || details.original_language === 'kn') {
            ids.set(m.id, { title: m.title, release_date: m.release_date });
            rescued += 1;
          }
          await new Promise((r) => setTimeout(r, 80));
        } catch {
          /* ignore */
        }
      }
    }
    if (rescued) console.log(`  ${w.label} (rescued via IN scan): +${rescued}`);
    await new Promise((r) => setTimeout(r, 200));
  }

  console.log(`\nUnique films to enrich: ${ids.size}`);
  let created = 0;
  let updated = 0;
  let failed = 0;
  let i = 0;

  for (const [tmdbId, meta] of ids) {
    i += 1;
    try {
      const result = await importMovie(tmdbId, i <= 6);
      if (result.skipped) {
        console.log(`  · skip ${meta.title} (${result.reason})`);
      } else if (result.created) {
        created += 1;
        console.log(`  + ${result.movie.titleEn} (${meta.release_date || 'TBA'})`);
      } else {
        updated += 1;
        console.log(`  ~ ${result.movie.titleEn} (${meta.release_date || 'TBA'})`);
      }
      await new Promise((r) => setTimeout(r, 220));
    } catch (e) {
      failed += 1;
      console.error(`  ✗ ${meta.title}:`, e instanceof Error ? e.message : e);
    }
  }

  const thisMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthStart = new Date(`${thisMonth}-01T00:00:00.000Z`);
  const monthCount = await prisma.movie.count({
    where: {
      language: 'kn',
      releaseDate: {
        gte: monthStart,
        lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
      },
    },
  });

  console.log(`\nDone. Created ${created}, updated ${updated}, failed ${failed}.`);
  console.log(`Kannada films with releaseDate in ${thisMonth}: ${monthCount}`);
  console.log(`Total TMDB movies in DB: ${await prisma.movie.count({ where: { tmdbId: { not: null } } })}`);
  console.log('Source: TMDB API (not endorsed/certified by TMDB).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

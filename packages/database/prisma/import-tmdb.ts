/**
 * Import real Kannada movies from TMDB into PostgreSQL.
 *
 * Usage:
 *   TMDB_API_KEY=... pnpm --filter @chitrapata/database import:tmdb
 *   pnpm --filter @chitrapata/database import:tmdb -- --pages=3 --replace-demo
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
  discoverKannadaMovies,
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
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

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

function parseArgs(argv: string[]) {
  const pages = Number(argv.find((a) => a.startsWith('--pages='))?.split('=')[1] ?? 3);
  const replaceDemo = argv.includes('--replace-demo');
  const maxCast = Number(argv.find((a) => a.startsWith('--cast='))?.split('=')[1] ?? 8);
  return { pages: Math.min(Math.max(pages, 1), 10), replaceDemo, maxCast };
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
  if (j.includes('director of photography') || j.includes('cinematograph')) {
    return PersonProfession.CINEMATOGRAPHER;
  }
  if (j.includes('editor')) return PersonProfession.EDITOR;
  if (j.includes('music') || j.includes('original music') || j.includes('composer')) {
    return PersonProfession.MUSIC_DIRECTOR;
  }
  if (j.includes('costume')) return PersonProfession.COSTUME_DESIGNER;
  if (j.includes('makeup')) return PersonProfession.MAKEUP_ARTIST;
  if (j.includes('sound')) return PersonProfession.SOUND_DESIGNER;
  if (j.includes('visual effect') || j.includes('vfx')) return PersonProfession.VFX;
  if (j.includes('stunt')) return PersonProfession.STUNT_COORDINATOR;
  if (j.includes('choreograph')) return PersonProfession.CHOREOGRAPHER;
  if (gender === 1) return PersonProfession.ACTRESS;
  if (gender === 2) return PersonProfession.ACTOR;
  return PersonProfession.OTHER_TECHNICIAN;
}

function castProfession(gender: number): PersonProfession {
  if (gender === 1) return PersonProfession.ACTRESS;
  if (gender === 2) return PersonProfession.ACTOR;
  return PersonProfession.ACTOR;
}

async function ensureUniqueSlug(base: string, exists: (slug: string) => Promise<boolean>) {
  let slug = slugify(base) || `tmdb-${Date.now()}`;
  if (!(await exists(slug))) return slug;
  for (let i = 2; i < 50; i++) {
    const candidate = `${slug}-${i}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${slug}-${Date.now()}`;
}

async function upsertGenre(name: string) {
  const slug = slugify(name);
  return prisma.genre.upsert({
    where: { slug },
    create: { slug, nameEn: name },
    update: { nameEn: name },
  });
}

async function upsertPersonFromCast(member: TmdbCast) {
  const existing = await prisma.person.findUnique({ where: { tmdbId: member.id } });
  const profession = castProfession(member.gender);
  const portraitUrl = tmdbImage(member.profile_path, 'w500');

  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: {
        nameEn: member.name,
        portraitUrl: portraitUrl ?? existing.portraitUrl,
        isDemo: false,
      },
    });
    await prisma.personRole.upsert({
      where: { personId_profession: { personId: existing.id, profession } },
      create: { personId: existing.id, profession, isPrimary: true },
      update: {},
    });
    return existing.id;
  }

  const slug = await ensureUniqueSlug(member.name, async (s) =>
    Boolean(await prisma.person.findUnique({ where: { slug: s } })),
  );

  const person = await prisma.person.create({
    data: {
      tmdbId: member.id,
      slug,
      nameEn: member.name,
      portraitUrl,
      isDemo: false,
      featured: member.order < 3,
      roles: { create: [{ profession, isPrimary: true }] },
    },
  });
  return person.id;
}

async function upsertPersonFromCrew(member: TmdbCrew) {
  const existing = await prisma.person.findUnique({ where: { tmdbId: member.id } });
  const profession = mapJob(member.job, member.gender);
  const portraitUrl = tmdbImage(member.profile_path, 'w500');

  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: {
        nameEn: member.name,
        portraitUrl: portraitUrl ?? existing.portraitUrl,
        isDemo: false,
      },
    });
    await prisma.personRole.upsert({
      where: { personId_profession: { personId: existing.id, profession } },
      create: { personId: existing.id, profession, isPrimary: false },
      update: {},
    });
    return existing.id;
  }

  let bioEn: string | undefined;
  try {
    const details = await getPersonDetails(member.id);
    bioEn = details.biography || undefined;
  } catch {
    /* optional */
  }

  const slug = await ensureUniqueSlug(member.name, async (s) =>
    Boolean(await prisma.person.findUnique({ where: { slug: s } })),
  );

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

async function importMovie(tmdbId: number, maxCast: number, featured: boolean) {
  const [en, kn, credits] = await Promise.all([
    getMovieDetails(tmdbId),
    getMovieDetailsKn(tmdbId).catch(() => null),
    getMovieCredits(tmdbId),
  ]);

  const status = mapStatus(en.status, en.release_date);
  const claimedRelease = en.release_date ? new Date(en.release_date) : null;
  const year =
    claimedRelease && !Number.isNaN(claimedRelease.getTime())
      ? claimedRelease.getFullYear()
      : null;

  const existing = await prisma.movie.findUnique({ where: { tmdbId } });
  const slug =
    existing?.slug ??
    (await ensureUniqueSlug(`${en.title}-${en.id}`, async (s) =>
      Boolean(await prisma.movie.findUnique({ where: { slug: s } })),
    ));

  const titleKn =
    kn?.title && kn.title !== en.title
      ? kn.title
      : kn?.original_title && /[\u0C80-\u0CFF]/.test(kn.original_title)
        ? kn.original_title
        : /[\u0C80-\u0CFF]/.test(en.original_title)
          ? en.original_title
          : null;

  const synopsisKn =
    kn?.overview && kn.overview.trim() && kn.overview !== en.overview ? kn.overview : null;

  // Chitrapata owns canonical release date. TMDB is evidence-only — never write verifiedReleaseDate.
  const hasCanonical = Boolean(existing?.verifiedReleaseDate);
  let nextReleaseDate = existing?.releaseDate ?? null;
  if (
    !hasCanonical &&
    !existing?.releaseDate &&
    claimedRelease &&
    !Number.isNaN(claimedRelease.getTime())
  ) {
    nextReleaseDate = claimedRelease;
  }

  const data: Prisma.MovieUncheckedCreateInput = {
    slug,
    tmdbId,
    imdbId: en.imdb_id || null,
    titleEn: en.title || en.original_title,
    titleKn,
    synopsisEn: en.overview || null,
    synopsisKn,
    posterUrl: tmdbImage(en.poster_path, 'w500'),
    backdropUrl: tmdbImage(en.backdrop_path, 'w780'),
    status,
    runtimeMinutes: en.runtime ?? null,
    releaseDate: nextReleaseDate,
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

  // genres
  await prisma.movieGenre.deleteMany({ where: { movieId: movie.id } });
  for (const g of en.genres ?? []) {
    const genre = await upsertGenre(g.name);
    await prisma.movieGenre.create({
      data: { movieId: movie.id, genreId: genre.id },
    });
  }

  // timeline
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

  // cast
  await prisma.movieCast.deleteMany({ where: { movieId: movie.id } });
  const cast = (credits.cast ?? []).slice(0, maxCast);
  for (const [i, member] of cast.entries()) {
    const personId = await upsertPersonFromCast(member);
    await prisma.movieCast.create({
      data: {
        movieId: movie.id,
        personId,
        character: member.character || null,
        billing: i,
      },
    });
  }

  // crew (key roles only)
  await prisma.movieCrew.deleteMany({ where: { movieId: movie.id } });
  const wantedJobs = new Set([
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
    'Costume Design',
  ]);
  const crew = (credits.crew ?? []).filter((c) => wantedJobs.has(c.job)).slice(0, 12);
  const seenCrew = new Set<string>();
  for (const member of crew) {
    const key = `${member.id}:${member.job}`;
    if (seenCrew.has(key)) continue;
    seenCrew.add(key);
    const personId = await upsertPersonFromCrew(member);
    await prisma.movieCrew.create({
      data: {
        movieId: movie.id,
        personId,
        role: mapJob(member.job, member.gender),
        credit: member.job,
      },
    });
  }

  // stills as gallery images (use posters as promotional frames)
  if (en.poster_path) {
    const existingImg = await prisma.galleryImage.findFirst({
      where: { movieId: movie.id, src: tmdbImage(en.poster_path, 'w780') ?? '' },
    });
    if (!existingImg) {
      await prisma.galleryImage.create({
        data: {
          movieId: movie.id,
          src: tmdbImage(en.poster_path, 'w780')!,
          thumbUrl: tmdbImage(en.poster_path, 'w500'),
          altEn: `${en.title} poster`,
          captionEn: `${en.title} — poster (TMDB)`,
          credit: 'The Movie Database (TMDB)',
          category: 'POSTERS',
          sortOrder: 0,
        },
      });
    }
  }

  return movie;
}

async function main() {
  requireTmdbKey();
  const { pages, replaceDemo, maxCast } = parseArgs(process.argv.slice(2));

  console.log(`Importing Kannada movies from TMDB (${pages} page(s))...`);

  const tmdbSource = await prisma.source.findFirst({ where: { name: 'The Movie Database (TMDB)' } });
  if (!tmdbSource) {
    await prisma.source.create({
      data: {
        name: 'The Movie Database (TMDB)',
        url: 'https://www.themoviedb.org',
        type: 'DATABASE',
        reliability: 0.9,
      },
    });
  }
  if (replaceDemo) {
    console.log('Removing previous isDemo=true movies/people (keeping TMDB rows)...');
    await prisma.movie.deleteMany({ where: { isDemo: true, tmdbId: null } });
    await prisma.person.deleteMany({ where: { isDemo: true, tmdbId: null } });
  }

  let imported = 0;
  let failed = 0;

  for (let page = 1; page <= pages; page++) {
    const list = await discoverKannadaMovies(page);
    console.log(`Page ${page}/${pages}: ${list.results.length} titles (TMDB total ${list.total_results})`);

    for (const [idx, item] of list.results.entries()) {
      try {
        const featured = page === 1 && idx < 4;
        const movie = await importMovie(item.id, maxCast, featured);
        imported += 1;
        console.log(`  ✓ ${movie.titleEn}${movie.titleKn ? ` / ${movie.titleKn}` : ''}`);
        // gentle rate limit
        await new Promise((r) => setTimeout(r, 250));
      } catch (err) {
        failed += 1;
        console.error(`  ✗ TMDB ${item.id} ${item.title}:`, err instanceof Error ? err.message : err);
      }
    }
  }

  const totals = {
    movies: await prisma.movie.count({ where: { tmdbId: { not: null } } }),
    people: await prisma.person.count({ where: { tmdbId: { not: null } } }),
  };

  console.log(`\nDone. Imported/updated this run: ${imported}, failed: ${failed}`);
  console.log(`DB now has ${totals.movies} TMDB movies and ${totals.people} TMDB people.`);
  console.log('Attribution: This product uses the TMDB API but is not endorsed or certified by TMDB.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

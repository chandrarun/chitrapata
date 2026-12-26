import { PersonProfession, type PrismaClient } from '@prisma/client';
import {
  getMovieCredits,
  getMovieDetails,
  getPersonDetails,
  slugify,
  tmdbImage,
  type TmdbCast,
  type TmdbCredits,
  type TmdbCrew,
} from './client.ts';

const CREW_JOBS = new Set([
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

export function mapTmdbJob(job: string, gender: number): PersonProfession {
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

async function uniquePersonSlug(prisma: PrismaClient, name: string, tmdbId: number) {
  const slug = slugify(name) || `person-${tmdbId}`;
  if (!(await prisma.person.findUnique({ where: { slug } }))) return slug;
  return `${slug}-${tmdbId}`;
}

async function upsertTmdbPerson(
  prisma: PrismaClient,
  member: { id: number; name: string; profile_path: string | null },
  profession: PersonProfession,
  withBio: boolean,
): Promise<string> {
  const portraitUrl = tmdbImage(member.profile_path, 'w500');
  const existing = await prisma.person.findUnique({ where: { tmdbId: member.id } });
  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: { nameEn: member.name, portraitUrl: portraitUrl ?? existing.portraitUrl, isDemo: false },
    });
    return existing.id;
  }
  let bioEn: string | undefined;
  if (withBio) {
    try {
      bioEn = (await getPersonDetails(member.id)).biography || undefined;
    } catch {
      /* optional */
    }
  }
  const person = await prisma.person.create({
    data: {
      tmdbId: member.id,
      slug: await uniquePersonSlug(prisma, member.name, member.id),
      nameEn: member.name,
      bioEn,
      portraitUrl,
      isDemo: false,
      roles: { create: [{ profession, isPrimary: true }] },
    },
  });
  return person.id;
}

export function upsertTmdbCastPerson(prisma: PrismaClient, member: TmdbCast) {
  const profession = member.gender === 1 ? PersonProfession.ACTRESS : PersonProfession.ACTOR;
  return upsertTmdbPerson(prisma, member, profession, false);
}

export function upsertTmdbCrewPerson(prisma: PrismaClient, member: TmdbCrew) {
  return upsertTmdbPerson(prisma, member, mapTmdbJob(member.job, member.gender), true);
}

/** Replaces the movie's cast (top 10) and key crew with TMDB credits. */
export async function replaceMovieCreditsFromTmdb(
  prisma: PrismaClient,
  movieId: string,
  credits: TmdbCredits,
): Promise<{ cast: number; crew: number }> {
  await prisma.movieCast.deleteMany({ where: { movieId } });
  let cast = 0;
  for (const [i, member] of (credits.cast ?? []).slice(0, 10).entries()) {
    const personId = await upsertTmdbCastPerson(prisma, member);
    await prisma.movieCast.create({
      data: { movieId, personId, character: member.character || null, billing: i },
    });
    cast += 1;
  }

  await prisma.movieCrew.deleteMany({ where: { movieId } });
  let crew = 0;
  const seen = new Set<string>();
  for (const member of (credits.crew ?? []).filter((c) => CREW_JOBS.has(c.job)).slice(0, 12)) {
    const key = `${member.id}:${member.job}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const personId = await upsertTmdbCrewPerson(prisma, member);
    await prisma.movieCrew.create({
      data: { movieId, personId, role: mapTmdbJob(member.job, member.gender), credit: member.job },
    });
    crew += 1;
  }
  return { cast, crew };
}

/**
 * Fills cast, crew, genres, runtime and IMDb id from TMDB for a movie that has no cast or crew
 * yet. Movies an admin has already credited are left untouched.
 */
export async function fillMovieDetailsFromTmdb(
  prisma: PrismaClient,
  movieId: string,
  tmdbId: number,
): Promise<{ skipped: boolean; cast: number; crew: number; genres: number }> {
  const [castCount, crewCount] = await Promise.all([
    prisma.movieCast.count({ where: { movieId } }),
    prisma.movieCrew.count({ where: { movieId } }),
  ]);
  if (castCount > 0 || crewCount > 0) return { skipped: true, cast: 0, crew: 0, genres: 0 };

  const [details, credits] = await Promise.all([getMovieDetails(tmdbId), getMovieCredits(tmdbId)]);

  const movie = await prisma.movie.findUnique({
    where: { id: movieId },
    select: { runtimeMinutes: true, imdbId: true, _count: { select: { genres: true } } },
  });
  if (!movie) return { skipped: true, cast: 0, crew: 0, genres: 0 };

  await prisma.movie.update({
    where: { id: movieId },
    data: {
      runtimeMinutes: movie.runtimeMinutes ?? details.runtime ?? null,
      imdbId: movie.imdbId ?? details.imdb_id ?? null,
    },
  });

  let genres = 0;
  if (movie._count.genres === 0) {
    for (const g of details.genres ?? []) {
      const slug = slugify(g.name);
      const genre = await prisma.genre.upsert({
        where: { slug },
        create: { slug, nameEn: g.name },
        update: {},
      });
      await prisma.movieGenre.create({ data: { movieId, genreId: genre.id } });
      genres += 1;
    }
  }

  const { cast, crew } = await replaceMovieCreditsFromTmdb(prisma, movieId, credits);
  return { skipped: false, cast, crew, genres };
}

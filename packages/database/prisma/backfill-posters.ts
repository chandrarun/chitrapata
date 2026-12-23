/**
 * One-shot: apply pending safe AIUpdates (poster/synopsis/backdrop/ids)
 * and backfill Movie.posterUrl from TMDB when still empty.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();
const SAFE = new Set([
  'posterUrl',
  'backdropUrl',
  'synopsisEn',
  'synopsisKn',
  'imdbId',
  'officialWebsite',
  'runtimeMinutes',
]);

async function tmdbPoster(tmdbId: number): Promise<{ poster: string | null; backdrop: string | null; overview: string | null }> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) return { poster: null, backdrop: null, overview: null };
  const url = new URL(`https://api.themoviedb.org/3/movie/${tmdbId}`);
  url.searchParams.set('api_key', key);
  const res = await fetch(url);
  if (!res.ok) return { poster: null, backdrop: null, overview: null };
  const data = (await res.json()) as {
    poster_path: string | null;
    backdrop_path: string | null;
    overview: string | null;
  };
  return {
    poster: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
    backdrop: data.backdrop_path ? `https://image.tmdb.org/t/p/w780${data.backdrop_path}` : null,
    overview: data.overview || null,
  };
}

async function main() {
  const pending = await prisma.aIUpdate.findMany({
    where: { status: 'PENDING', entityType: 'Movie', field: { in: [...SAFE] } },
  });

  let applied = 0;
  for (const u of pending) {
    if (!u.proposedValue) continue;
    const data: Record<string, unknown> = {};
    if (u.field === 'posterUrl') data.posterUrl = u.proposedValue;
    if (u.field === 'backdropUrl') data.backdropUrl = u.proposedValue;
    if (u.field === 'synopsisEn') data.synopsisEn = u.proposedValue;
    if (u.field === 'synopsisKn') data.synopsisKn = u.proposedValue;
    if (u.field === 'imdbId') data.imdbId = u.proposedValue;
    if (u.field === 'officialWebsite') data.officialWebsite = u.proposedValue;
    if (!Object.keys(data).length) continue;

    await prisma.movie.update({ where: { id: u.entityId }, data });
    await prisma.aIUpdate.update({
      where: { id: u.id },
      data: { status: 'APPROVED', reviewedAt: new Date(), reason: `${u.reason ?? ''} [auto-backfill empty safe field]` },
    });
    applied += 1;
  }

  const missing = await prisma.movie.findMany({
    where: {
      OR: [{ posterUrl: null }, { posterUrl: '' }],
      tmdbId: { not: null },
    },
    select: { id: true, tmdbId: true, titleEn: true, synopsisEn: true, backdropUrl: true },
  });

  let filled = 0;
  for (const m of missing) {
    if (!m.tmdbId) continue;
    const t = await tmdbPoster(m.tmdbId);
    const data: Record<string, unknown> = {};
    if (t.poster) data.posterUrl = t.poster;
    if (t.backdrop && !m.backdropUrl) data.backdropUrl = t.backdrop;
    if (t.overview && !m.synopsisEn) data.synopsisEn = t.overview;
    if (!Object.keys(data).length) continue;
    await prisma.movie.update({ where: { id: m.id }, data });
    filled += 1;
    await new Promise((r) => setTimeout(r, 120));
  }

  console.log(`Applied ${applied} pending safe updates; filled ${filled} movies missing posters from TMDB.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

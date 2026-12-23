/**
 * Remove bogus movie rows from noisy Wikipedia list parsing.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

const NOISE =
  /^(List of|WP:|Category:|File:|Template:|box office|gross revenue|Kannada language|Karnataka$|The Hindu|News18|The Economic Times|The New Indian Express|AI-generated|Humaramovie|NDTV|Vishwavani|Hombale Films|KRG Studios|PRK Productions|Paramvah|Rockline|Jio Studios|V Creations)/i;
const PERSON =
  /\((actor|actress|director|producer|singer|composer|cinematographer|writer|television presenter|Kannada actor|Tamil actor)\)/i;

async function main() {
  const candidates = await prisma.movie.findMany({
    where: {
      year: { in: [2024, 2025, 2026] },
      isDemo: false,
    },
    select: {
      id: true,
      titleEn: true,
      posterUrl: true,
      synopsisEn: true,
      tmdbId: true,
      imdbId: true,
      releaseDate: true,
    },
  });

  const ids = candidates
    .filter((m) => {
      if (NOISE.test(m.titleEn) || PERSON.test(m.titleEn)) return true;
      // Wiki-noise pattern: no external ids, no poster, no synopsis
      if (!m.tmdbId && !m.imdbId && !m.posterUrl && !m.synopsisEn) return true;
      return false;
    })
    .map((m) => m.id);

  console.log(`Deleting ${ids.length} noisy / unverified stub rows…`);
  await prisma.evidence.deleteMany({ where: { entityType: 'Movie', entityId: { in: ids } } });
  await prisma.aIUpdate.deleteMany({ where: { entityType: 'Movie', entityId: { in: ids } } });
  await prisma.filmCandidate.deleteMany({ where: { movieId: { in: ids } } }).catch(() => undefined);
  await prisma.movieGenre.deleteMany({ where: { movieId: { in: ids } } }).catch(() => undefined);
  await prisma.movieCast.deleteMany({ where: { movieId: { in: ids } } }).catch(() => undefined);
  await prisma.movieCrew.deleteMany({ where: { movieId: { in: ids } } }).catch(() => undefined);
  await prisma.productionTimelineItem.deleteMany({ where: { movieId: { in: ids } } }).catch(() => undefined);
  const result = await prisma.movie.deleteMany({ where: { id: { in: ids } } });
  console.log(`Deleted ${result.count}.`);

  const byYear = await prisma.movie.groupBy({
    by: ['year'],
    where: { year: { in: [2024, 2025, 2026] } },
    _count: true,
    orderBy: { year: 'desc' },
  });
  console.log('Remaining:', byYear);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

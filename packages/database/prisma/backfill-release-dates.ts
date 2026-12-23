/**
 * Backfill provisional releaseDate for every Movie with a TMDB id.
 * Chitrapata owns canonical verifiedReleaseDate — this script never writes it.
 * TMDB claims are stored as Evidence; provisional releaseDate is filled only when empty
 * (or left unchanged when a conflicting claim appears).
 *
 * Usage:
 *   pnpm --filter @chitrapata/database backfill:release-dates
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { getMovieDetails, requireTmdbKey } from '../src/tmdb/client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

async function main() {
  requireTmdbKey();

  const movies = await prisma.movie.findMany({
    where: { tmdbId: { not: null } },
    select: {
      id: true,
      tmdbId: true,
      titleEn: true,
      releaseDate: true,
      verifiedReleaseDate: true,
      year: true,
    },
    orderBy: { titleEn: 'asc' },
  });

  console.log(`Updating release dates for ${movies.length} TMDB-linked movies…`);
  console.log('(Chitrapata owns canonical; TMDB is evidence-only)\n');

  const tmdbSource =
    (await prisma.source.findFirst({ where: { name: 'TMDB', type: 'STRUCTURED_DATABASE' } })) ??
    (await prisma.source.findFirst({ where: { name: { contains: 'TMDB' } } }));

  let filled = 0;
  let evidenceOnly = 0;
  let unchanged = 0;
  let failed = 0;
  let skippedNoDate = 0;

  for (let i = 0; i < movies.length; i++) {
    const movie = movies[i]!;
    const tmdbId = movie.tmdbId!;
    try {
      const details = await getMovieDetails(tmdbId);
      const claimedRaw = details.release_date?.trim() || null;
      if (!claimedRaw) {
        skippedNoDate += 1;
        console.log(`  · ${movie.titleEn} — no TMDB date`);
        continue;
      }

      const claimed = new Date(claimedRaw);
      if (Number.isNaN(claimed.getTime())) {
        skippedNoDate += 1;
        continue;
      }

      const claimedYmd = claimed.toISOString().slice(0, 10);
      const hasCanonical = Boolean(movie.verifiedReleaseDate);
      const provisionalYmd = movie.releaseDate
        ? movie.releaseDate.toISOString().slice(0, 10)
        : null;

      await prisma.evidence
        .create({
          data: {
            entityType: 'Movie',
            entityId: movie.id,
            fieldName: 'releaseDate',
            oldValue: provisionalYmd,
            proposedValue: claimedYmd,
            sourceId: tmdbSource?.id,
            sourceUrl: `https://www.themoviedb.org/movie/${tmdbId}`,
            evidenceText: `TMDB primary_release_date=${claimedRaw} (evidence only; Chitrapata owns canonical)`,
            evidenceHash: `tmdb-release-backfill-${tmdbId}-${claimedYmd}`,
            sourcePriority: 4,
            confidenceScore: 0.7,
            verificationStatus: 'REPORTED',
          },
        })
        .catch(() => undefined);

      if (hasCanonical) {
        evidenceOnly += 1;
        if (i < 20 || i % 25 === 0) {
          console.log(
            `  = ${movie.titleEn} — canonical kept (${movie.verifiedReleaseDate!.toISOString().slice(0, 10)}); TMDB claim ${claimedYmd} as evidence`,
          );
        }
      } else if (!provisionalYmd) {
        await prisma.movie.update({
          where: { id: movie.id },
          data: {
            releaseDate: claimed,
            year: claimed.getUTCFullYear(),
          },
        });
        filled += 1;
        console.log(`  + ${movie.titleEn} → provisional ${claimedYmd}`);
      } else if (provisionalYmd === claimedYmd) {
        unchanged += 1;
      } else {
        // Conflict with provisional — evidence only; do not overwrite
        evidenceOnly += 1;
        console.log(
          `  ~ ${movie.titleEn} — keep provisional ${provisionalYmd}; TMDB claims ${claimedYmd} (evidence)`,
        );
      }

      await new Promise((r) => setTimeout(r, 220));
    } catch (e) {
      failed += 1;
      console.error(`  ✗ ${movie.titleEn}:`, e instanceof Error ? e.message : e);
    }
  }

  const withDate = await prisma.movie.count({
    where: { tmdbId: { not: null }, releaseDate: { not: null } },
  });
  const missing = await prisma.movie.count({
    where: { tmdbId: { not: null }, releaseDate: null },
  });

  console.log(`\nDone.`);
  console.log(`  Provisional filled: ${filled}`);
  console.log(`  Evidence only (canonical/conflict): ${evidenceOnly}`);
  console.log(`  Already matching: ${unchanged}`);
  console.log(`  No TMDB date: ${skippedNoDate}`);
  console.log(`  Failed: ${failed}`);
  console.log(`  TMDB movies with releaseDate: ${withDate} (missing: ${missing})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

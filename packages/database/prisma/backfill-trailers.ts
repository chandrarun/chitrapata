/**
 * Fetch YouTube trailers for Kannada movies — YouTube is the only source
 * (YouTube Data API v3 search). Does not use TMDB /movie/videos.
 *
 *   pnpm --filter @chitrapata/database backfill:trailers
 *   pnpm --filter @chitrapata/database backfill:trailers -- --limit=100
 *   pnpm --filter @chitrapata/database backfill:trailers -- --year=2026
 *   pnpm --filter @chitrapata/database backfill:trailers -- --missing-only
 *   pnpm --filter @chitrapata/database backfill:trailers -- --dry-run
 *
 * Auth: YOUTUBE_API_KEY or GOOGLE_CSE_API_KEY (enable YouTube Data API v3).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PrismaClient, VideoType } from '@prisma/client';
import {
  hasYoutubeSearch,
  searchYoutubeTrailer,
  youtubeThumbUrl,
} from '../src/youtube/trailers.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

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

async function main() {
  if (!hasYoutubeSearch()) {
    console.error(
      'Set YOUTUBE_API_KEY (or GOOGLE_CSE_API_KEY) and enable YouTube Data API v3 on the Google Cloud project.',
    );
    process.exit(1);
  }

  const dryRun = argFlag('dry-run');
  const missingOnly = argFlag('missing-only') || !argFlag('refresh');
  const limit = argNum('limit');
  const year = argNum('year');

  const movies = await prisma.movie.findMany({
    where: {
      industry: 'KANNADA_CINEMA',
      ...(year != null ? { year } : {}),
      ...(missingOnly
        ? {
            videos: {
              none: { type: { in: [VideoType.TRAILER, VideoType.TEASER] } },
            },
          }
        : {}),
    },
    select: { id: true, titleEn: true, year: true, posterUrl: true },
    orderBy: [{ year: 'desc' }, { titleEn: 'asc' }],
    ...(limit != null ? { take: limit } : {}),
  });

  console.log('YouTube trailer backfill (YouTube Data API — sole source)');
  console.log(
    `Mode: ${dryRun ? 'dry-run' : 'apply'} | ${missingOnly ? 'missing-only' : 'refresh'} | ${movies.length} movies${year ? ` | year=${year}` : ''}`,
  );

  const stats = {
    found: 0,
    missing: 0,
    failed: 0,
    written: 0,
    stoppedForQuota: false,
  };
  const stillMissing: { title: string; year: number | null }[] = [];

  for (const movie of movies) {
    try {
      const hit = await searchYoutubeTrailer(movie.titleEn, movie.year);
      if (!hit) {
        stats.missing += 1;
        stillMissing.push({ title: movie.titleEn, year: movie.year });
        if (stats.missing <= 25 || stats.missing % 50 === 0) {
          console.log(`  · no YouTube hit — ${movie.titleEn} (${movie.year ?? '?'})`);
        }
      } else {
        stats.found += 1;
        console.log(`  ✓ [youtube] ${movie.titleEn} — ${hit.key} (${hit.title.slice(0, 60)})`);
        if (!dryRun) {
          await prisma.video.deleteMany({
            where: {
              movieId: movie.id,
              type: { in: [VideoType.TRAILER, VideoType.TEASER] },
              url: { contains: 'youtube.com' },
            },
          });
          await prisma.video.create({
            data: {
              movieId: movie.id,
              titleEn: hit.title.slice(0, 200) || `${movie.titleEn} Trailer`,
              type: VideoType.TRAILER,
              url: hit.url,
              thumbnailUrl: youtubeThumbUrl(hit.key),
            },
          });
          if (!movie.posterUrl) {
            await prisma.movie.update({
              where: { id: movie.id },
              data: { posterUrl: youtubeThumbUrl(hit.key) },
            });
          }
          stats.written += 1;
        }
      }
      // Search costs 100 quota units; pace lightly
      await sleep(250);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'YOUTUBE_QUOTA' || /YOUTUBE_QUOTA/i.test(err.message)) {
        stats.stoppedForQuota = true;
        console.warn(`\n⚠ YouTube API quota exhausted — stopping. Resume later with --missing-only.`);
        console.warn(`  ${err.message}`);
        // Remaining untired titles count as still missing for report
        break;
      }
      stats.failed += 1;
      console.error(`  ✗ ${movie.titleEn}:`, err.message);
      await sleep(500);
    }
  }

  const report = {
    at: new Date().toISOString(),
    source: 'youtube_data_api',
    dryRun,
    missingOnly,
    year: year ?? null,
    processed: stats.found + stats.missing + stats.failed,
    ...stats,
    sampleMissing: stillMissing.slice(0, 50),
  };
  const outPath = path.resolve(__dirname, '../../../docs/youtube-trailer-backfill.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n── Summary ──');
  console.log(`Found: ${stats.found} | no hit: ${stats.missing} | failed: ${stats.failed} | written: ${stats.written}`);
  if (stats.stoppedForQuota) console.log('Stopped early: daily YouTube API quota (default ~100 searches/day).');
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

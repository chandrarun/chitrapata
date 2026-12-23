/**
 * Chitrapata Full Movie Agent
 *
 * Pipeline:
 *   Select catalogue films missing full-movie links
 *     → Search YouTube for full-length matches
 *     → Score / skip trailer-like hits
 *     → Update Video rows as FULL_MOVIE + PENDING (never auto-approve)
 *     → Admin approve → public Watch full movie
 */

import type { PrismaClient } from '@prisma/client';
import { VideoReviewStatus, VideoType } from '@prisma/client';
import {
  hasYoutubeSearch,
  searchYoutubeFullMovie,
  youtubeThumbUrl,
  type YoutubeFullMovieHit,
} from '../../../database/src/youtube/fullMovies.ts';
import { AGENT_IDS } from './agentRegistry.js';
import { assertAgentExecutionAllowed } from './agentExecutionGuard.js';

export type FullMovieAgentOptions = {
  dryRun?: boolean;
  /** Default true unless refresh mode. Skip films that already have APPROVED or PENDING FULL_MOVIE. */
  missingOnly?: boolean;
  limit?: number;
  year?: number;
  triggerType?: string;
};

export type FullMovieAgentStats = {
  found: number;
  missing: number;
  failed: number;
  written: number;
  skippedRejected: number;
  skippedExisting: number;
  stoppedForQuota: boolean;
  errors: string[];
};

export type FullMovieAgentHitSample = {
  title: string;
  year: number | null;
  videoId: string;
  hitTitle: string;
  score: number;
  via?: string;
};

export type FullMovieAgentMissingSample = {
  title: string;
  year: number | null;
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function runFullMovieAgent(
  prisma: PrismaClient,
  options: FullMovieAgentOptions = {},
): Promise<{
  stats: FullMovieAgentStats;
  sampleHits: FullMovieAgentHitSample[];
  sampleMissing: FullMovieAgentMissingSample[];
  missingOnly: boolean;
}> {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.FULL_MOVIE, {
    triggerType: options.triggerType ?? 'manual',
  });

  const dryRun = Boolean(options.dryRun);
  const missingOnly = options.missingOnly !== false;
  const limit = options.limit;
  const year = options.year;

  const stats: FullMovieAgentStats = {
    found: 0,
    missing: 0,
    failed: 0,
    written: 0,
    skippedRejected: 0,
    skippedExisting: 0,
    stoppedForQuota: false,
    errors: [],
  };
  const sampleHits: FullMovieAgentHitSample[] = [];
  const sampleMissing: FullMovieAgentMissingSample[] = [];

  if (!hasYoutubeSearch()) {
    const msg =
      'Set YOUTUBE_API_KEY (or GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX) and enable YouTube Data API v3.';
    stats.errors.push(msg);
    throw Object.assign(new Error(msg), { code: 'MISSING_YOUTUBE_CREDENTIALS' });
  }

  const movies = await prisma.movie.findMany({
    where: {
      industry: 'KANNADA_CINEMA',
      ...(year != null ? { year } : {}),
      ...(missingOnly
        ? {
            videos: {
              none: {
                type: VideoType.FULL_MOVIE,
                reviewStatus: { in: [VideoReviewStatus.APPROVED, VideoReviewStatus.PENDING] },
              },
            },
          }
        : {}),
    },
    select: { id: true, titleEn: true, year: true },
    orderBy: [{ year: 'desc' }, { titleEn: 'asc' }],
    ...(limit != null ? { take: limit } : {}),
  });

  for (const movie of movies) {
    try {
      const hit: YoutubeFullMovieHit | null = await searchYoutubeFullMovie(movie.titleEn, movie.year);
      if (!hit) {
        stats.missing += 1;
        sampleMissing.push({ title: movie.titleEn, year: movie.year });
        if (stats.missing <= 25 || stats.missing % 50 === 0) {
          console.log(`  · no hit — ${movie.titleEn} (${movie.year ?? '?'})`);
        }
      } else {
        stats.found += 1;
        console.log(
          `  ✓ [${hit.via ?? 'youtube'}] ${movie.titleEn} — ${hit.key} score=${hit.score} (${hit.title.slice(0, 50)})`,
        );
        sampleHits.push({
          title: movie.titleEn,
          year: movie.year,
          videoId: hit.key,
          hitTitle: hit.title,
          score: hit.score,
          via: hit.via,
        });

        if (!dryRun) {
          const existing = await prisma.video.findFirst({
            where: {
              movieId: movie.id,
              type: VideoType.FULL_MOVIE,
              url: hit.url,
            },
          });

          if (existing?.reviewStatus === VideoReviewStatus.REJECTED) {
            stats.skippedRejected += 1;
            console.log(`    skip rejected URL for ${movie.titleEn}`);
          } else if (existing) {
            stats.skippedExisting += 1;
          } else {
            // Never create APPROVED; never touch existing APPROVED rows for other URLs.
            await prisma.video.create({
              data: {
                movieId: movie.id,
                titleEn: hit.title.slice(0, 200) || `${movie.titleEn} Full Movie`,
                type: VideoType.FULL_MOVIE,
                reviewStatus: VideoReviewStatus.PENDING,
                url: hit.url,
                thumbnailUrl: youtubeThumbUrl(hit.key),
                channelTitle: hit.channelTitle ?? null,
                durationSeconds: hit.durationSeconds ?? null,
                discoveredAt: new Date(),
              },
            });
            stats.written += 1;
          }
        }
      }
      await sleep(250);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'YOUTUBE_QUOTA' || /YOUTUBE_QUOTA/i.test(err.message)) {
        stats.stoppedForQuota = true;
        console.warn(`\n⚠ YouTube API quota exhausted — stopping. Resume later with --missing-only.`);
        console.warn(`  ${err.message}`);
        break;
      }
      stats.failed += 1;
      stats.errors.push(`${movie.titleEn}: ${err.message}`);
      console.error(`  ✗ ${movie.titleEn}:`, err.message);
      await sleep(500);
    }
  }

  return { stats, sampleHits, sampleMissing, missingOnly };
}

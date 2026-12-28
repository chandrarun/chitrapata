import type { PrismaClient } from '@prisma/client';
import {
  checkYoutubeVideoAvailable,
  getMovieVideos,
  pickYoutubeTrailer,
  searchYoutubeTrailerDetailed,
  youtubeIdFromUrl,
  youtubeThumbUrl,
  youtubeTrailerSearchUsable,
  youtubeWatchUrl,
} from '@chitrapata/database';

export type TrailerFinderStats = {
  checked: number;
  found: number;
  fromTmdb: number;
  fromYoutubeSearch: number;
  youtubeSearches: number;
  youtubeUnavailable: boolean;
  errors: string[];
};

export type TrailerFinderOptions = {
  /** Checked first, even if they were searched recently. */
  priorityMovieIds?: string[];
  /** Max films looked at per run (TMDB lookups are free). */
  limit?: number;
  /** Max YouTube searches per run — each costs 100 of the 10,000 daily quota units. */
  youtubeSearchLimit?: number;
};

const RECHECK_DAYS = 7;

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

type Hit = {
  key: string;
  title: string;
  channelTitle?: string;
  via: 'tmdb' | 'youtube_search';
  type: 'TRAILER' | 'TEASER';
};

/**
 * Finds YouTube trailers for films that have none. Uses the film's TMDB video list first (free,
 * usually the official upload), then YouTube search. Every find is saved as a PENDING trailer
 * so it only goes public after an admin approves it.
 */
export async function findMissingTrailers(
  prisma: PrismaClient,
  opts: TrailerFinderOptions = {},
): Promise<TrailerFinderStats> {
  const limit = opts.limit ?? envInt('AGENTIC_TRAILER_LIMIT', 40);
  const youtubeSearchLimit =
    opts.youtubeSearchLimit ?? envInt('AGENTIC_TRAILER_YOUTUBE_SEARCHES', 20);
  const stats: TrailerFinderStats = {
    checked: 0,
    found: 0,
    fromTmdb: 0,
    fromYoutubeSearch: 0,
    youtubeSearches: 0,
    youtubeUnavailable: false,
    errors: [],
  };
  if (limit === 0) return stats;

  const missingTrailer = {
    isDemo: false,
    publicationStatus: { not: 'REJECTED' as const },
    videos: {
      none: {
        type: 'TRAILER' as const,
        reviewStatus: { in: ['APPROVED' as const, 'PENDING' as const] },
      },
    },
  };
  const select = {
    id: true,
    titleEn: true,
    year: true,
    tmdbId: true,
    videos: {
      // Rejected videos, plus teasers / announcements already on the film, are never re-added.
      where: { type: { in: ['TRAILER' as const, 'TEASER' as const, 'TITLE_ANNOUNCEMENT' as const] } },
      select: { url: true, type: true, reviewStatus: true },
    },
  };

  const priority = opts.priorityMovieIds?.length
    ? await prisma.movie.findMany({
        where: { ...missingTrailer, id: { in: opts.priorityMovieIds } },
        select,
        take: limit,
      })
    : [];
  const cutoff = new Date(Date.now() - RECHECK_DAYS * 24 * 60 * 60 * 1000);
  const backlog =
    priority.length < limit
      ? await prisma.movie.findMany({
          where: {
            ...missingTrailer,
            id: { notIn: priority.map((m) => m.id) },
            OR: [{ trailerCheckedAt: null }, { trailerCheckedAt: { lt: cutoff } }],
          },
          orderBy: [{ releaseDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
          select,
          take: limit - priority.length,
        })
      : [];

  for (const movie of [...priority, ...backlog]) {
    stats.checked += 1;
    const rejected = new Set(
      movie.videos.map((v) => youtubeIdFromUrl(v.url)).filter((k): k is string => Boolean(k)),
    );
    const hasTeaser = movie.videos.some((v) => v.type === 'TEASER' && v.reviewStatus !== 'REJECTED');
    let hit: Hit | null = null;
    let tmdbDone = !movie.tmdbId;
    let youtubeDone = false;

    if (movie.tmdbId) {
      try {
        const pick = pickYoutubeTrailer((await getMovieVideos(movie.tmdbId)).results ?? []);
        const type = pick?.type === 'Teaser' ? ('TEASER' as const) : ('TRAILER' as const);
        if (pick && !rejected.has(pick.key) && !(type === 'TEASER' && hasTeaser)) {
          const live = await checkYoutubeVideoAvailable(pick.key);
          if (live?.available) {
            hit = {
              key: pick.key,
              title: live.title || pick.name,
              channelTitle: live.channelTitle,
              via: 'tmdb',
              type,
            };
          }
          tmdbDone = live !== null;
        } else {
          tmdbDone = true;
        }
      } catch (e) {
        stats.errors.push(`TMDB videos for "${movie.titleEn}": ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    if (!hit && !stats.youtubeUnavailable && stats.youtubeSearches < youtubeSearchLimit) {
      if (!youtubeTrailerSearchUsable()) {
        stats.youtubeUnavailable = true;
      } else {
        stats.youtubeSearches += 1;
        try {
          const res = await searchYoutubeTrailerDetailed(movie.titleEn, movie.year);
          if (res.hit && !rejected.has(res.hit.key)) {
            hit = {
              key: res.hit.key,
              title: res.hit.title,
              channelTitle: res.hit.channelTitle,
              via: 'youtube_search',
              type: 'TRAILER',
            };
          }
          youtubeDone = res.searched;
          if (!res.searched && !youtubeTrailerSearchUsable()) stats.youtubeUnavailable = true;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/YOUTUBE_QUOTA/.test(msg)) stats.youtubeUnavailable = true;
          else stats.errors.push(`YouTube search for "${movie.titleEn}": ${msg}`);
        }
      }
    }

    if (hit) {
      await prisma.video.create({
        data: {
          movieId: movie.id,
          titleEn: hit.title || `${movie.titleEn} ${hit.type === 'TEASER' ? 'Teaser' : 'Trailer'}`,
          type: hit.type,
          url: youtubeWatchUrl(hit.key),
          thumbnailUrl: youtubeThumbUrl(hit.key),
          channelTitle: hit.channelTitle ?? null,
          reviewStatus: 'PENDING',
          discoveredAt: new Date(),
          reviewNote: hit.via === 'tmdb' ? 'Found by Agentic via TMDB' : 'Found by Agentic via YouTube search',
        },
      });
      stats.found += 1;
      if (hit.via === 'tmdb') stats.fromTmdb += 1;
      else stats.fromYoutubeSearch += 1;
    }

    // With YouTube search unavailable, a finished TMDB lookup still counts so the backlog moves on.
    if (hit || youtubeDone || (tmdbDone && stats.youtubeUnavailable)) {
      await prisma.movie.update({ where: { id: movie.id }, data: { trailerCheckedAt: new Date() } });
    }
  }

  return stats;
}

import type { PrismaClient, AgentRunType } from '@prisma/client';
import { AGENT_ID } from '../config/sourceWeights.js';
import { classifyKannadaFilm } from '../services/kannadaClassifier.js';
import { matchMovieEntity } from '../services/entityResolution.js';
import { evidenceHash, scoreConfidence } from '../services/confidence.js';
import {
  decideReleaseDateUpdate,
  isCanonicalReleaseSource,
} from '../services/releaseDateAuthority.js';
import { ensureTmdbSource } from '../discovery/tmdb.js';
import { slugify } from '../utils/normalize.js';
import {
  istDateString,
  istDayStart,
  daysAgoIst,
  showDateTimeIst,
  parseDailyScheduleFromEnv,
} from '../utils/ist.js';
import { discoverAllKannadaInWindow, fillMovieDetailsFromTmdb } from '@chitrapata/database';
import { AGENT_IDS } from './agentRegistry.js';
import { assertAgentExecutionAllowed } from './agentExecutionGuard.js';
import { findMissingTrailers, type TrailerFinderStats } from './trailerFinder.js';

export type DailyPhase =
  | 'DAILY_RELEASE_DISCOVERY'
  | 'DAILY_RELEASE_VERIFICATION'
  | 'DAILY_THEATRE_VERIFICATION'
  | 'DAILY_RECONCILIATION';

export type DailyRunOptions = {
  phase?: DailyPhase;
  targetDate?: string; // YYYY-MM-DD IST
  triggerType?: string;
};

type TmdbListItem = {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  original_language: string;
};

type TmdbPaged = { results: TmdbListItem[]; total_pages: number };

const IMG = 'https://image.tmdb.org/t/p';

async function tmdbFetch<T>(pathname: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) throw new Error('TMDB_API_KEY missing');
  const url = new URL(`https://api.themoviedb.org/3${pathname}`);
  url.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`TMDB ${pathname} failed (${res.status})`);
      return (await res.json()) as T;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt >= 2 || !/fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(msg)) throw e;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

function shiftDate(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/** Creates a catalogue movie from a TMDB listing; it stays hidden until an admin approves it. */
async function createPendingMovie(
  prisma: PrismaClient,
  film: Pick<
    TmdbListItem,
    'id' | 'title' | 'original_title' | 'overview' | 'poster_path' | 'backdrop_path' | 'release_date'
  >,
  opts: { fallbackReleaseDate: Date | null; confidenceScore: number; upcoming?: boolean },
) {
  const base = slugify(film.title || film.original_title) || `tmdb-${film.id}`;
  let slug = base;
  let n = 1;
  while (await prisma.movie.findUnique({ where: { slug } })) {
    slug = `${base}-${++n}`;
  }
  const releaseDate = film.release_date ? new Date(film.release_date) : opts.fallbackReleaseDate;
  const upcoming = opts.upcoming ?? (!releaseDate || releaseDate.getTime() > Date.now());
  return prisma.movie.create({
    data: {
      slug,
      tmdbId: film.id,
      titleEn: film.title || film.original_title,
      synopsisEn: film.overview || null,
      posterUrl: film.poster_path ? `${IMG}/w500${film.poster_path}` : null,
      backdropUrl: film.backdrop_path ? `${IMG}/w780${film.backdrop_path}` : null,
      releaseDate,
      year: releaseDate ? releaseDate.getUTCFullYear() : null,
      language: 'kn',
      industry: 'KANNADA_CINEMA',
      status: upcoming ? 'READY' : 'RELEASED',
      theatricalStatus: upcoming ? 'UPCOMING' : 'UNKNOWN',
      verificationStatus: 'REPORTED',
      confidenceScore: opts.confidenceScore,
      isDemo: false,
      publicationStatus: 'PENDING_REVIEW',
    },
  });
}

/**
 * Agentic (Daily): new/upcoming Kannada films from TMDB with cast & crew, YouTube trailers,
 * release-date verification and theatre listings.
 * Does not fabricate showtimes. Booking platforms without authorized access → SOURCE_UNAVAILABLE.
 */
export async function runDailyIntelligence(
  prisma: PrismaClient,
  options: DailyRunOptions = {},
): Promise<{ runId: string; status: string; phase: DailyPhase }> {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.CINEMA_DAILY, {
    triggerType: options.triggerType ?? 'scheduled',
  });

  const schedule = parseDailyScheduleFromEnv();
  const targetDate = options.targetDate ?? istDateString();
  const phase: DailyPhase = options.phase ?? 'DAILY_RECONCILIATION';
  const dayStart = istDayStart(targetDate);
  const month = Number(targetDate.slice(5, 7));
  const year = Number(targetDate.slice(0, 4));

  const run = await prisma.agentRun.create({
    data: {
      runType: phase as AgentRunType,
      targetMonth: month,
      targetYear: year,
      status: 'RUNNING',
    },
  });

  const errors: { source?: string; message: string }[] = [];
  let sourcesChecked = 0;
  let candidatesFound = 0;
  let moviesCreated = 0;
  let moviesUpdated = 0;
  let changesDetected = 0;
  let conflictsDetected = 0;
  let updatesProposed = 0;
  let newTheatreListings = 0;
  let moviesNoLongerFound = 0;
  const newMovieIds: string[] = [];
  let catalogueAdded = 0;
  let creditsFilled = 0;
  let trailerStats: TrailerFinderStats | null = null;

  try {
    const tmdbSource = await ensureTmdbSource(prisma);
    sourcesChecked += 1;

    // ── Expire past showtimes (Asia/Kolkata) ─────────────────────────────
    if (phase === 'DAILY_THEATRE_VERIFICATION' || phase === 'DAILY_RECONCILIATION') {
      const openShows = await prisma.theatreShow.findMany({
        where: {
          availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
          showDate: { lte: dayStart },
        },
        take: 2000,
      });
      const now = new Date();
      for (const show of openShows) {
        const when = showDateTimeIst(show.showDate, show.showTime);
        if (when.getTime() < now.getTime()) {
          await prisma.theatreShow.update({
            where: { id: show.id },
            data: { availabilityStatus: 'COMPLETED' },
          });
        }
      }
    }

    // ── Discovery: TMDB Kannada releases for target date ─────────────────
    if (phase === 'DAILY_RELEASE_DISCOVERY' || phase === 'DAILY_RECONCILIATION') {
      try {
        if (!process.env.TMDB_API_KEY?.trim()) {
          errors.push({ source: 'TMDB', message: 'TMDB_API_KEY not configured' });
        } else {
          const data = await tmdbFetch<TmdbPaged>('/discover/movie', {
            with_original_language: 'kn',
            include_adult: 'false',
            'primary_release_date.gte': targetDate,
            'primary_release_date.lte': targetDate,
            sort_by: 'popularity.desc',
            page: 1,
          });
          candidatesFound = data.results.length;

          const existing = await prisma.movie.findMany({
            select: { id: true, titleEn: true, titleKn: true, tmdbId: true, imdbId: true },
          });
          const pool = existing.map((m) => ({
            id: m.id,
            title: m.titleEn,
            alternateTitles: m.titleKn ? [m.titleKn] : [],
            tmdbId: m.tmdbId,
            imdbId: m.imdbId,
          }));

          for (const film of data.results) {
            const classification = classifyKannadaFilm({
              originalLanguage: film.original_language,
              titleEn: film.title,
            });

            let candidate = await prisma.dailyReleaseCandidate.findFirst({
              where: {
                tmdbId: film.id,
                targetDate: dayStart,
              },
            });

            if (!candidate) {
              candidate = await prisma.dailyReleaseCandidate.create({
                data: {
                  title: film.title || film.original_title,
                  targetDate: dayStart,
                  discoverySourceId: tmdbSource.id,
                  discoveryUrl: `https://www.themoviedb.org/movie/${film.id}`,
                  releaseDate: film.release_date ? new Date(film.release_date) : dayStart,
                  originalLanguage: film.original_language,
                  confidenceScore: scoreConfidence({ sourceType: 'STRUCTURED_DATABASE' }),
                  verificationStatus: 'DISCOVERED',
                  tmdbId: film.id,
                  agentRunId: run.id,
                },
              });
            }

            if (classification.industry !== 'KANNADA_CINEMA') {
              await prisma.dailyReleaseCandidate.update({
                where: { id: candidate.id },
                data: {
                  verificationStatus: 'REJECTED',
                  rejectionReason: `Not Kannada: ${classification.reasons.join(',')}`,
                },
              });
              continue;
            }

            // Single structured source is not enough for public RELEASED_TODAY
            const conf = scoreConfidence({ sourceType: 'STRUCTURED_DATABASE' });
            const match = matchMovieEntity(
              {
                title: film.title,
                alternateTitles: [film.original_title],
                tmdbId: film.id,
              },
              pool,
            );

            let movieId = match.matchedId;
            if (!movieId && !match.requiresHumanReview) {
              const created = await createPendingMovie(prisma, film, {
                fallbackReleaseDate: dayStart,
                confidenceScore: conf,
                upcoming: true,
              });
              movieId = created.id;
              moviesCreated += 1;
              newMovieIds.push(created.id);
              pool.push({
                id: created.id,
                title: created.titleEn,
                alternateTitles: [],
                tmdbId: created.tmdbId,
                imdbId: null,
              });
            }

            await prisma.dailyReleaseCandidate.update({
              where: { id: candidate.id },
              data: {
                movieId: movieId ?? undefined,
                confidenceScore: conf,
                verificationStatus:
                  conf >= 0.95 ? 'CONFIRMED' : 'PENDING_VERIFICATION',
              },
            });

            // Evidence for release date — never auto-publish Released Today from TMDB alone
            if (movieId) {
              await prisma.evidence.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  fieldName: 'releaseDate',
                  proposedValue: targetDate,
                  sourceId: tmdbSource.id,
                  sourceUrl: `https://www.themoviedb.org/movie/${film.id}`,
                  evidenceText: `TMDB primary_release_date=${film.release_date} (evidence only; Chitrapata owns canonical)`,
                  evidenceHash: evidenceHash({
                    url: `https://www.themoviedb.org/movie/${film.id}`,
                    field: 'releaseDate',
                    value: targetDate,
                  }),
                  sourcePriority: 4,
                  confidenceScore: conf,
                  verificationStatus: 'REPORTED',
                },
              });

              await prisma.aIUpdate.create({
                data: {
                  entityType: 'Movie',
                  entityId: movieId,
                  field: 'releasedToday',
                  currentValue: null,
                  proposedValue: targetDate,
                  reason:
                    'Daily release candidate from STRUCTURED_DATABASE. Primary/official confirmation required before public Released Today.',
                  confidenceScore: conf,
                  status: conf >= 0.95 ? 'PENDING' : 'PENDING',
                  agentRunId: run.id,
                },
              });
              updatesProposed += 1;
            }
          }
        }
      } catch (e) {
        errors.push({ source: 'TMDB', message: e instanceof Error ? e.message : String(e) });
      }

      // Booking platforms without authorized keys — record unavailable, do not scrape
      const bookingSources = await prisma.source.findMany({
        where: { type: 'BOOKING_PLATFORM', active: true },
      });
      for (const src of bookingSources) {
        sourcesChecked += 1;
        if (!src.crawlAllowed) {
          errors.push({
            source: src.name,
            message: 'SOURCE_UNAVAILABLE — crawl not authorized; respect ToS / prefer official API',
          });
          await prisma.source.update({
            where: { id: src.id },
            data: {
              lastCheckedAt: new Date(),
              lastFailureAt: new Date(),
              lastFailureMsg: 'SOURCE_UNAVAILABLE',
            },
          });
        }
      }

      // ── Catalogue: recent + upcoming Kannada films not yet in the catalogue ──
      if (process.env.TMDB_API_KEY?.trim()) {
        try {
          const maxCreates = envInt('AGENTIC_NEW_MOVIES_PER_RUN', 25);
          const list = await discoverAllKannadaInWindow({
            gte: shiftDate(targetDate, -envInt('AGENTIC_DISCOVERY_DAYS_BACK', 60)),
            lte: shiftDate(targetDate, envInt('AGENTIC_DISCOVERY_DAYS_AHEAD', 365)),
            maxPages: 5,
          });
          const existing = await prisma.movie.findMany({
            select: { id: true, titleEn: true, titleKn: true, tmdbId: true, imdbId: true },
          });
          const known = new Set(existing.map((m) => m.tmdbId).filter((id): id is number => id != null));
          const pool = existing.map((m) => ({
            id: m.id,
            title: m.titleEn,
            alternateTitles: m.titleKn ? [m.titleKn] : [],
            tmdbId: m.tmdbId,
            imdbId: m.imdbId,
          }));
          for (const film of list) {
            if (catalogueAdded >= maxCreates) break;
            if (known.has(film.id)) continue;
            const classification = classifyKannadaFilm({
              originalLanguage: film.original_language,
              titleEn: film.title,
            });
            if (classification.industry !== 'KANNADA_CINEMA') continue;
            const match = matchMovieEntity(
              { title: film.title, alternateTitles: [film.original_title], tmdbId: film.id },
              pool,
            );
            if (match.matchedId || match.requiresHumanReview) continue;
            const created = await createPendingMovie(prisma, film, {
              fallbackReleaseDate: null,
              confidenceScore: scoreConfidence({ sourceType: 'STRUCTURED_DATABASE' }),
            });
            known.add(film.id);
            pool.push({ id: created.id, title: created.titleEn, alternateTitles: [], tmdbId: film.id, imdbId: null });
            newMovieIds.push(created.id);
            catalogueAdded += 1;
            moviesCreated += 1;
          }
          candidatesFound += list.length;
        } catch (e) {
          errors.push({ source: 'TMDB catalogue', message: e instanceof Error ? e.message : String(e) });
        }

        // ── Cast & crew: new films first, then a few existing films with no credits ──
        try {
          const backfill = await prisma.movie.findMany({
            where: {
              isDemo: false,
              tmdbId: { not: null },
              id: { notIn: newMovieIds },
              cast: { none: {} },
              crew: { none: {} },
            },
            orderBy: [{ releaseDate: { sort: 'desc', nulls: 'last' } }],
            select: { id: true },
            take: envInt('AGENTIC_CREDITS_BACKFILL_PER_RUN', 10),
          });
          const targets = await prisma.movie.findMany({
            where: { id: { in: [...newMovieIds, ...backfill.map((m) => m.id)] }, tmdbId: { not: null } },
            select: { id: true, tmdbId: true, titleEn: true },
          });
          for (const m of targets) {
            try {
              const r = await fillMovieDetailsFromTmdb(prisma, m.id, m.tmdbId!);
              if (!r.skipped && r.cast + r.crew > 0) {
                creditsFilled += 1;
                moviesUpdated += 1;
              }
            } catch (e) {
              errors.push({
                source: 'TMDB credits',
                message: `${m.titleEn}: ${e instanceof Error ? e.message : String(e)}`,
              });
            }
          }
        } catch (e) {
          errors.push({ source: 'TMDB credits', message: e instanceof Error ? e.message : String(e) });
        }
      }

      // ── Trailers: YouTube trailers for films without one (saved as pending) ──
      try {
        trailerStats = await findMissingTrailers(prisma, { priorityMovieIds: newMovieIds });
        for (const msg of trailerStats.errors.slice(0, 10)) {
          errors.push({ source: 'Trailers', message: msg });
        }
        if (trailerStats.youtubeUnavailable) {
          errors.push({
            source: 'YouTube',
            message:
              'SOURCE_UNAVAILABLE — YouTube search not usable (enable YouTube Data API v3 for YOUTUBE_API_KEY, or set GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX). TMDB trailer links still checked.',
          });
        }
      } catch (e) {
        errors.push({ source: 'Trailers', message: e instanceof Error ? e.message : String(e) });
      }
    }

    // ── Verification: promote confirmed candidates with primary evidence ─
    if (phase === 'DAILY_RELEASE_VERIFICATION' || phase === 'DAILY_RECONCILIATION') {
      const pending = await prisma.dailyReleaseCandidate.findMany({
        where: {
          targetDate: dayStart,
          verificationStatus: { in: ['DISCOVERED', 'VERIFYING', 'PENDING_VERIFICATION'] },
        },
      });

      for (const c of pending) {
        if (!c.movieId) continue;

        const movie = await prisma.movie.findUnique({ where: { id: c.movieId } });
        if (!movie) continue;

        // Evidence for this release date — prefer primary/official sources in hierarchy
        const evidenceRows = await prisma.evidence.findMany({
          where: {
            entityId: c.movieId,
            fieldName: 'releaseDate',
            proposedValue: targetDate,
            verificationStatus: { in: ['CONFIRMED', 'REPORTED'] },
          },
          include: { source: true },
          orderBy: { confidenceScore: 'desc' },
          take: 10,
        });

        const primaryEvidence = evidenceRows.find(
          (e) => e.source && isCanonicalReleaseSource(e.source.type),
        );
        const bestEvidence = primaryEvidence ?? evidenceRows[0];
        const claimSourceType = bestEvidence?.source?.type ?? 'STRUCTURED_DATABASE';
        const supportingCanonical = evidenceRows.filter(
          (e) => e.source && isCanonicalReleaseSource(e.source.type),
        ).length;

        // Chitrapata owns canonical — TMDB/etc. cannot silently set verifiedReleaseDate
        const decision = decideReleaseDateUpdate({
          claim: {
            value: targetDate,
            sourceType: claimSourceType,
            sourceId: bestEvidence?.sourceId ?? c.discoverySourceId,
            sourceName: bestEvidence?.source?.name,
            sourceUrl: bestEvidence?.sourceUrl ?? c.discoveryUrl,
            official: Boolean(primaryEvidence),
          },
          currentCanonical: movie.verifiedReleaseDate,
          currentProvisional: movie.releaseDate,
          supportingCanonicalClaims: Math.max(0, supportingCanonical - 1),
        });

        if (decision.action === 'set_canonical' && 'value' in decision) {
          const oldDate = movie.verifiedReleaseDate?.toISOString().slice(0, 10) ?? null;
          if (oldDate && oldDate !== targetDate) {
            changesDetected += 1;
            await prisma.changeRecord.create({
              data: {
                entityType: 'Movie',
                entityId: movie.id,
                field: 'verifiedReleaseDate',
                oldValue: oldDate,
                newValue: targetDate,
                sourceId: c.discoverySourceId,
                confidenceScore: decision.confidence,
                status: 'DETECTED',
                agentRunId: run.id,
              },
            });
            await prisma.intelligenceMovieEvent
              .create({
                data: {
                  movieId: movie.id,
                  type: 'RELEASE_DATE_CHANGED',
                  eventDate: dayStart,
                  title: 'Release date changed',
                  descriptionEn: `Previous ${oldDate} → ${targetDate}`,
                  sourceId: c.discoverySourceId ?? undefined,
                  sourceUrl: c.discoveryUrl,
                  confidenceScore: decision.confidence,
                  verificationStatus: 'REPORTED',
                },
              })
              .catch(() => undefined);
          }

          await prisma.movie.update({
            where: { id: movie.id },
            data: {
              status: 'RELEASED',
              theatricalStatus: 'RELEASED_TODAY',
              verifiedReleaseDate: dayStart,
              releaseDate: dayStart,
              theatricalReleaseVerified: true,
              verificationStatus: 'CONFIRMED',
              industry: 'KANNADA_CINEMA',
              language: 'kn',
            },
          });
          moviesUpdated += 1;

          await prisma.intelligenceMovieEvent
            .create({
              data: {
                movieId: movie.id,
                type: 'THEATRICAL_RELEASE',
                eventDate: dayStart,
                title: 'Theatrical release',
                descriptionEn: `Verified theatrical release on ${targetDate}`,
                sourceId: c.discoverySourceId ?? undefined,
                sourceUrl: c.discoveryUrl,
                confidenceScore: decision.confidence,
                verificationStatus: 'CONFIRMED',
              },
            })
            .catch(() => undefined);

          await prisma.dailyReleaseCandidate.update({
            where: { id: c.id },
            data: { verificationStatus: 'CONFIRMED' },
          });
        } else if (decision.action === 'set_provisional' && 'value' in decision) {
          await prisma.movie.update({
            where: { id: movie.id },
            data: {
              releaseDate: dayStart,
              theatricalStatus: movie.theatricalStatus === 'UNKNOWN' ? 'UPCOMING' : movie.theatricalStatus,
              verificationStatus: 'REPORTED',
            },
          });
          moviesUpdated += 1;
          await prisma.dailyReleaseCandidate.update({
            where: { id: c.id },
            data: { verificationStatus: 'PENDING_VERIFICATION' },
          });
          await prisma.aIUpdate.create({
            data: {
              entityType: 'Movie',
              entityId: movie.id,
              field: 'releasedToday',
              currentValue: null,
              proposedValue: targetDate,
              reason: decision.reason,
              confidenceScore: decision.confidence,
              status: 'PENDING',
              agentRunId: run.id,
            },
          });
          updatesProposed += 1;
        } else if (decision.action === 'propose' || decision.action === 'conflict') {
          if (decision.action === 'conflict') conflictsDetected += 1;
          await prisma.aIUpdate.create({
            data: {
              entityType: 'Movie',
              entityId: movie.id,
              field: 'verifiedReleaseDate',
              currentValue: movie.verifiedReleaseDate?.toISOString().slice(0, 10) ?? null,
              proposedValue: targetDate,
              reason: decision.reason,
              confidenceScore: decision.confidence,
              status: decision.action === 'conflict' ? 'CONFLICTED' : 'PENDING',
              agentRunId: run.id,
            },
          });
          updatesProposed += 1;
          await prisma.dailyReleaseCandidate.update({
            where: { id: c.id },
            data: { verificationStatus: 'PENDING_VERIFICATION' },
          });
        }
        // ignore → leave candidate pending; evidence already stored in discovery
      }

      // Soft: movies with confirmed verifiedReleaseDate == today already
      await prisma.movie.updateMany({
        where: {
          verifiedReleaseDate: dayStart,
          industry: 'KANNADA_CINEMA',
          theatricalReleaseVerified: true,
          theatricalStatus: { not: 'RUNNING' },
        },
        data: { theatricalStatus: 'RELEASED_TODAY', status: 'RELEASED' },
      });
    }

    // ── Theatre: Running Today from verified TheatreShow evidence only ───
    if (phase === 'DAILY_THEATRE_VERIFICATION' || phase === 'DAILY_RECONCILIATION') {
      const showsToday = await prisma.theatreShow.findMany({
        where: {
          showDate: dayStart,
          availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
        },
        select: { movieId: true },
        distinct: ['movieId'],
      });
      const runningIds = showsToday.map((s) => s.movieId);
      newTheatreListings = await prisma.theatreShow.count({
        where: {
          showDate: dayStart,
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });

      if (runningIds.length) {
        await prisma.movie.updateMany({
          where: { id: { in: runningIds }, industry: 'KANNADA_CINEMA' },
          data: { theatricalStatus: 'RUNNING', status: 'THEATRICAL' },
        });
        moviesUpdated += runningIds.length;
      }

      // Do not mark NO_LONGER_RUNNING from absence of one source.
      // Only demote RUNNING → UNKNOWN when no shows for configurable confirmations.
      const stillMarkedRunning = await prisma.movie.findMany({
        where: { theatricalStatus: 'RUNNING' },
        select: { id: true },
      });
      for (const m of stillMarkedRunning) {
        if (runningIds.includes(m.id)) continue;
        const recentShows = await prisma.theatreShow.count({
          where: {
            movieId: m.id,
            showDate: { gte: daysAgoIst(schedule.noLongerRunningConfirmations) },
            availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
          },
        });
        if (recentShows === 0) {
          // Still not enough for NO_LONGER_RUNNING without repeated verification — set UNKNOWN
          await prisma.movie.update({
            where: { id: m.id },
            data: { theatricalStatus: 'UNKNOWN' },
          });
          moviesNoLongerFound += 1;
        }
      }
    }

    // Reset RELEASED_TODAY for previous days without shows → keep RELEASED production status
    if (phase === 'DAILY_RECONCILIATION') {
      await prisma.movie.updateMany({
        where: {
          theatricalStatus: 'RELEASED_TODAY',
          verifiedReleaseDate: { lt: dayStart },
        },
        data: { theatricalStatus: 'UNKNOWN' },
      });
    }

    const releasedToday = await prisma.movie.count({
      where: {
        industry: 'KANNADA_CINEMA',
        OR: [
          { theatricalStatus: 'RELEASED_TODAY' },
          {
            verifiedReleaseDate: dayStart,
            theatricalReleaseVerified: true,
          },
        ],
      },
    });
    const runningToday = await prisma.movie.count({
      where: { theatricalStatus: 'RUNNING', industry: 'KANNADA_CINEMA' },
    });
    const upcoming = await prisma.movie.count({
      where: {
        industry: 'KANNADA_CINEMA',
        OR: [
          { releaseDate: { gt: dayStart } },
          { verifiedReleaseDate: { gt: dayStart } },
          { theatricalStatus: 'UPCOMING' },
        ],
      },
    });
    const pendingReview = await prisma.aIUpdate.count({
      where: { status: 'PENDING', createdAt: { gte: dayStart } },
    });

    const reportJson = {
      title: 'Chitrapata Daily Cinema Report',
      date: targetDate,
      phase,
      newKannadaReleases: releasedToday,
      runningToday,
      upcomingReleases: upcoming,
      releaseDateChanges: changesDetected,
      newTheatreListings,
      moviesNoLongerFound,
      conflicts: conflictsDetected,
      pendingReview,
      catalogueAdded,
      creditsFilled,
      trailersChecked: trailerStats?.checked ?? 0,
      trailersFound: trailerStats?.found ?? 0,
      trailersFromTmdb: trailerStats?.fromTmdb ?? 0,
      trailersFromYoutubeSearch: trailerStats?.fromYoutubeSearch ?? 0,
      youtubeSearches: trailerStats?.youtubeSearches ?? 0,
    };

    const reportMarkdown = `# Chitrapata Daily Cinema Report

**Date:** ${targetDate}
**Phase:** ${phase}

| Metric | Count |
|--------|------:|
| New Kannada Releases | ${releasedToday} |
| Running Today | ${runningToday} |
| Upcoming Releases | ${upcoming} |
| Release Date Changes | ${changesDetected} |
| New Theatre Listings | ${newTheatreListings} |
| Movies No Longer Found | ${moviesNoLongerFound} |
| Conflicts | ${conflictsDetected} |
| Pending Review | ${pendingReview} |
| New Movies Added (pending) | ${catalogueAdded} |
| Movies Given Cast & Crew | ${creditsFilled} |
| Trailers Found (pending) | ${trailerStats?.found ?? 0} of ${trailerStats?.checked ?? 0} checked |
`;

    await prisma.dailyAgentReport.upsert({
      where: { reportDate: dayStart },
      create: {
        reportDate: dayStart,
        newKannadaReleases: releasedToday,
        runningToday,
        upcomingReleases: upcoming,
        releaseDateChanges: changesDetected,
        newTheatreListings,
        moviesNoLongerFound,
        conflicts: conflictsDetected,
        pendingReview,
        reportJson,
        reportMarkdown,
        agentRunId: run.id,
      },
      update: {
        newKannadaReleases: releasedToday,
        runningToday,
        upcomingReleases: upcoming,
        releaseDateChanges: changesDetected,
        newTheatreListings,
        moviesNoLongerFound,
        conflicts: conflictsDetected,
        pendingReview,
        reportJson,
        reportMarkdown,
        agentRunId: run.id,
      },
    });

    const hardErrors = errors.filter((e) => !String(e.message).includes('SOURCE_UNAVAILABLE'));
    const status =
      hardErrors.length === 0
        ? 'COMPLETED'
        : candidatesFound > 0 || moviesUpdated > 0 || moviesCreated > 0
          ? 'PARTIAL'
          : 'FAILED';

    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        completedAt: new Date(),
        sourcesChecked,
        candidatesFound,
        moviesCreated,
        moviesUpdated,
        changesDetected,
        conflictsDetected,
        updatesProposed,
        errorCount: errors.length,
        status,
        errors: errors.length ? errors : undefined,
        reportJson,
        reportMarkdown,
      },
    });

    console.log(`[${AGENT_ID}] Daily ${phase} finished: ${status} (${run.id})`);
    return { runId: run.id, status, phase };
  } catch (fatal) {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        errorCount: errors.length + 1,
        errors: [...errors, { message: fatal instanceof Error ? fatal.message : String(fatal) }],
      },
    });
    throw fatal;
  }
}

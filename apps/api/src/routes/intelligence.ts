import express from 'express';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import {
  runMonthlyIntelligence,
  currentTargetPeriod,
  runDailyIntelligence,
  executeNewsAgentRun,
  runFullMovieAgent,
} from '@chitrapata/intelligence';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  startYoutubeUrlScraper,
  getYoutubeScraperStatus,
  requestYoutubeScraperStop,
} from '../lib/youtubeScraperRunner.js';

export const intelligenceRouter = express.Router();

const runBodySchema = z.object({
  runType: z
    .enum([
      'MONTHLY_FILM_INTELLIGENCE_RUN',
      'RUN_CURRENT_MONTH',
      'RUN_SPECIFIC_MONTH',
      'RUN_SPECIFIC_YEAR',
      'RUN_SPECIFIC_MOVIE',
      'REVERIFY_MOVIE',
    ])
    .optional(),
  targetYear: z.number().int().min(1900).max(2100).optional(),
  targetMonth: z.number().int().min(1).max(12).optional(),
  movieId: z.string().uuid().optional(),
});

/** Manual / scheduled monthly run */
intelligenceRouter.post('/run', async (req, res, next) => {
  try {
    const body = runBodySchema.parse(req.body ?? {});
    const period = currentTargetPeriod();
    const result = await runMonthlyIntelligence(prisma, {
      runType: body.runType ?? 'MONTHLY_FILM_INTELLIGENCE_RUN',
      targetYear: body.targetYear ?? period.targetYear,
      targetMonth: body.targetMonth ?? period.targetMonth,
      movieId: body.movieId,
      triggerType: 'manual',
    });
    const run = await prisma.agentRun.findUnique({ where: { id: result.runId } });
    res.status(202).json({ ok: true, ...result, run });
  } catch (e) {
    next(e);
  }
});

/** Daily release & theatre intelligence */
intelligenceRouter.post('/run/daily', async (req, res, next) => {
  try {
    const body = z
      .object({
        phase: z
          .enum([
            'DAILY_RELEASE_DISCOVERY',
            'DAILY_RELEASE_VERIFICATION',
            'DAILY_THEATRE_VERIFICATION',
            'DAILY_RECONCILIATION',
          ])
          .optional(),
        targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(req.body ?? {});
    const result = await runDailyIntelligence(prisma, { ...body, triggerType: 'manual' });
    const run = await prisma.agentRun.findUnique({ where: { id: result.runId } });
    res.status(202).json({ ok: true, ...result, run });
  } catch (e) {
    next(e);
  }
});

/** News Agent — collect → extract → link → dedupe → verify → save NewsArticle */
intelligenceRouter.post('/run/news', async (req, res, next) => {
  try {
    const body = z
      .object({
        dryRun: z.boolean().optional(),
        limit: z.number().int().min(1).max(80).optional(),
        maxPerSource: z.number().int().min(1).max(40).optional(),
      })
      .parse(req.body ?? {});
    const result = await executeNewsAgentRun(prisma, 'MANUAL', {
      dryRun: body.dryRun ?? false,
      limit: body.limit ?? 25,
      maxPerSource: body.maxPerSource,
    });
    if (result.skipped) {
      res.status(409).json({
        ok: false,
        statusCode: 409,
        message: 'News agent is already running',
        data: { runId: result.runId, status: result.status },
      });
      return;
    }
    res.json({
      ok: true,
      data: { runId: result.runId, status: result.status, stats: result.stats },
    });
  } catch (e) {
    next(e);
  }
});

/** Full Movie Agent — YouTube search → PENDING FULL_MOVIE Video rows (never auto-approve) */
intelligenceRouter.post('/run/full-movies', async (req, res, next) => {
  try {
    const body = z
      .object({
        dryRun: z.boolean().optional(),
        /** Default true: only films without APPROVED/PENDING full movie */
        missingOnly: z.boolean().optional(),
        /** Omit to process all eligible catalogue films */
        limit: z.number().int().min(1).max(10_000).optional().nullable(),
        year: z.number().int().min(1934).max(2100).optional().nullable(),
      })
      .parse(req.body ?? {});

    const dryRun = body.dryRun ?? false;
    const missingOnly = body.missingOnly !== false;
    const limit = body.limit == null ? undefined : body.limit;
    const year = body.year == null ? undefined : body.year;

    const { stats, sampleHits, sampleMissing, missingOnly: resolvedMissing } = await runFullMovieAgent(
      prisma,
      { dryRun, missingOnly, limit, year, triggerType: 'manual' },
    );

    const report = {
      at: new Date().toISOString(),
      source: 'full_movie_agent',
      via: 'admin_api',
      dryRun,
      missingOnly: resolvedMissing,
      year: year ?? null,
      limit: limit ?? null,
      processed: stats.found + stats.missing + stats.failed,
      found: stats.found,
      missing: stats.missing,
      failed: stats.failed,
      written: stats.written,
      skippedRejected: stats.skippedRejected,
      skippedExisting: stats.skippedExisting,
      stoppedForQuota: stats.stoppedForQuota,
      sampleHits: sampleHits.slice(0, 40),
      sampleMissing: sampleMissing.slice(0, 50),
    };

    try {
      const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
      const outPath = path.join(root, 'docs', 'youtube-full-movie-agent.json');
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
    } catch {
      /* report file is best-effort */
    }

    res.json({ ok: true, data: { stats, sampleHits, sampleMissing, report } });
  } catch (e) {
    next(e);
  }
});

/** Python YouTube URL scraper — year-required async kickstart with live progress */
intelligenceRouter.post('/run/youtube-scraper', async (req, res, next) => {
  try {
    const body = z
      .object({
        dryRun: z.boolean().optional(),
        missingOnly: z.boolean().optional(),
        refresh: z.boolean().optional(),
        limit: z.number().int().min(1).max(10_000).optional().nullable(),
        year: z.number().int().min(1934).max(2100),
      })
      .parse(req.body ?? {});

    try {
      const started = await startYoutubeUrlScraper({
        prisma,
        dryRun: body.dryRun ?? false,
        missingOnly: body.missingOnly !== false,
        refresh: body.refresh ?? false,
        limit: body.limit ?? null,
        year: body.year,
      });
      res.status(202).json({
        ok: true,
        data: {
          runId: started.runId,
          status: started.status,
          year: started.year,
          dryRun: started.dryRun,
          total: started.total,
        },
      });
    } catch (e) {
      const err = e as Error & { status?: number; code?: string };
      if (err.status === 409) {
        return res.status(409).json({ ok: false, error: err.message });
      }
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/youtube-scraper/status', async (_req, res, next) => {
  try {
    const data = getYoutubeScraperStatus();
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/youtube-scraper/stop', async (_req, res, next) => {
  try {
    try {
      const data = requestYoutubeScraperStop();
      res.json({ ok: true, data });
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 404) {
        return res.status(404).json({ ok: false, error: err.message });
      }
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/news/stats', async (_req, res, next) => {
  try {
    const [curated, demo, linkedMovie, lastArticle] = await Promise.all([
      prisma.newsArticle.count({ where: { isDemo: false } }),
      prisma.newsArticle.count({ where: { isDemo: true } }),
      prisma.newsArticle.count({ where: { isDemo: false, movieId: { not: null } } }),
      prisma.newsArticle.findFirst({
        where: { isDemo: false },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          slug: true,
          headlineEn: true,
          publishedAt: true,
          createdAt: true,
          source: { select: { name: true } },
        },
      }),
    ]);
    res.json({
      data: {
        curated,
        demo,
        linkedMovie,
        lastArticle,
      },
    });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/daily-reports', async (_req, res, next) => {
  try {
    const reports = await prisma.dailyAgentReport.findMany({
      orderBy: { reportDate: 'desc' },
      take: 30,
    });
    res.json({ data: reports });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/run/month', async (req, res, next) => {
  try {
    const body = z
      .object({
        targetYear: z.number().int(),
        targetMonth: z.number().int().min(1).max(12),
      })
      .parse(req.body);
    const result = await runMonthlyIntelligence(prisma, {
      runType: 'RUN_SPECIFIC_MONTH',
      triggerType: 'manual',
      ...body,
    });
    res.status(202).json({ ok: true, ...result });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/run/movie/:id', async (req, res, next) => {
  try {
    const period = currentTargetPeriod();
    const result = await runMonthlyIntelligence(prisma, {
      runType: 'RUN_SPECIFIC_MOVIE',
      movieId: req.params.id,
      targetYear: period.targetYear,
      targetMonth: period.targetMonth,
      triggerType: 'manual',
    });
    res.status(202).json({ ok: true, ...result });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/runs', async (_req, res, next) => {
  try {
    const runs = await prisma.agentRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
    res.json({ data: runs });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/runs/:id', async (req, res, next) => {
  try {
    const run = await prisma.agentRun.findUnique({
      where: { id: req.params.id },
      include: {
        updates: { take: 100, orderBy: { createdAt: 'desc' } },
        conflicts: { take: 50 },
        candidates: { take: 100 },
      },
    });
    if (!run) return res.status(404).json({ error: 'Run not found' });
    res.json({ data: run });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const latest = await prisma.agentRun.findFirst({ orderBy: { startedAt: 'desc' } });
    const pending = await prisma.aIUpdate.count({ where: { status: 'PENDING' } });
    const conflicts = await prisma.conflict.count({ where: { status: 'OPEN' } });
    const sources = await prisma.source.count({ where: { active: true } });
    const daily = await prisma.dailyAgentReport.findFirst({ orderBy: { reportDate: 'desc' } });
    const releasedToday = await prisma.movie.count({ where: { theatricalStatus: 'RELEASED_TODAY' } });
    const runningToday = await prisma.movie.count({ where: { theatricalStatus: 'RUNNING' } });
    const upcoming = await prisma.movie.count({ where: { theatricalStatus: 'UPCOMING' } });
    res.json({
      data: {
        latestRun: latest,
        latestDailyReport: daily,
        summary: {
          moviesDiscovered: latest?.candidatesFound ?? 0,
          newMovies: latest?.moviesCreated ?? 0,
          updatedMovies: latest?.moviesUpdated ?? 0,
          conflicts,
          needsReview: pending,
          sourcesActive: sources,
          releasedToday,
          runningToday,
          upcoming,
        },
      },
    });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/updates', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const updates = await prisma.aIUpdate.findMany({
      where: status ? { status: status as 'PENDING' } : undefined,
      include: {
        evidence: {
          include: { source: { select: { name: true, type: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const movieIds = [
      ...new Set(
        updates.filter((u) => u.entityType === 'Movie').map((u) => u.entityId),
      ),
    ];
    const movies = movieIds.length
      ? await prisma.movie.findMany({
          where: { id: { in: movieIds } },
          select: {
            id: true,
            slug: true,
            titleEn: true,
            titleKn: true,
            publicationStatus: true,
            releaseDate: true,
            verifiedReleaseDate: true,
            tmdbId: true,
          },
        })
      : [];
    const movieById = new Map(movies.map((m) => [m.id, m]));

    const data = updates.map((u) => {
      const movie = u.entityType === 'Movie' ? movieById.get(u.entityId) : null;
      const evidenceSources = [
        ...new Set(
          (u.evidence ?? [])
            .map((e) => e.source?.name)
            .filter((n): n is string => Boolean(n)),
        ),
      ];
      const isReleaseDate =
        u.field === 'releaseDate' || u.field === 'verifiedReleaseDate';
      return {
        ...u,
        reviewAction: 'UPDATE_EXISTING' as const,
        reviewActionLabel: 'Update existing movie',
        movie: movie
          ? {
              id: movie.id,
              slug: movie.slug,
              titleEn: movie.titleEn,
              titleKn: movie.titleKn,
              publicationStatus: movie.publicationStatus,
              releaseDate: movie.releaseDate,
              verifiedReleaseDate: movie.verifiedReleaseDate,
              tmdbId: movie.tmdbId,
            }
          : null,
        evidenceSources,
        releaseDateSourceNote: isReleaseDate
          ? 'Release date evidence: TMDB (primary), Times of India Kannada (second source). Chitrapata owns verifiedReleaseDate.'
          : null,
      };
    });

    res.json({ data });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/updates/:id', async (req, res, next) => {
  try {
    const update = await prisma.aIUpdate.findUnique({
      where: { id: req.params.id },
      include: { evidence: true },
    });
    if (!update) return res.status(404).json({ error: 'Update not found' });
    res.json({ data: update });
  } catch (e) {
    next(e);
  }
});

type ApprovableUpdate = {
  id: string;
  entityType: string;
  entityId: string;
  field: string;
  proposedValue: string | null;
  status: string;
};

async function applyAIUpdateApproval(update: ApprovableUpdate) {
  if (update.status === 'CONFLICTED') {
    throw Object.assign(new Error('Resolve conflict before approving'), { status: 400 });
  }

  if (update.entityType === 'Movie' && update.proposedValue != null) {
    const field = update.field;
    const data: Record<string, unknown> = {};
    if (field === 'releaseDate') data.releaseDate = new Date(update.proposedValue);
    else if (field === 'verifiedReleaseDate' || field === 'releasedToday') {
      const d = new Date(update.proposedValue);
      data.verifiedReleaseDate = d;
      data.releaseDate = d;
      data.theatricalReleaseVerified = true;
      if (field === 'releasedToday') {
        data.status = 'RELEASED';
        data.theatricalStatus = 'RELEASED_TODAY';
        data.verificationStatus = 'CONFIRMED';
      }
    } else if (field === 'titleEn') data.titleEn = update.proposedValue;
    else if (field === 'titleKn') data.titleKn = update.proposedValue;
    else if (field === 'posterUrl') data.posterUrl = update.proposedValue;
    else if (field === 'backdropUrl') data.backdropUrl = update.proposedValue;
    else if (field === 'synopsisEn') data.synopsisEn = update.proposedValue;
    else if (field === 'synopsisKn') data.synopsisKn = update.proposedValue;
    else if (field === 'imdbId') data.imdbId = update.proposedValue;
    else if (field === 'officialWebsite') data.officialWebsite = update.proposedValue;
    else if (field === 'certification') data.certification = update.proposedValue;
    else if (field === 'status') data.status = update.proposedValue;

    if (Object.keys(data).length) {
      await prisma.movie.update({ where: { id: update.entityId }, data });
    }
  }

  return prisma.aIUpdate.update({
    where: { id: update.id },
    data: { status: 'APPROVED', reviewedAt: new Date() },
  });
}

intelligenceRouter.post('/updates/approve-all', async (_req, res, next) => {
  try {
    const pending = await prisma.aIUpdate.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });

    const approved: Awaited<ReturnType<typeof applyAIUpdateApproval>>[] = [];
    for (const update of pending) {
      approved.push(await applyAIUpdateApproval(update));
    }

    res.json({ data: { approved: approved.length, updates: approved } });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/updates/:id/approve', async (req, res, next) => {
  try {
    const update = await prisma.aIUpdate.findUnique({ where: { id: req.params.id } });
    if (!update) return res.status(404).json({ error: 'Update not found' });
    if (update.status === 'CONFLICTED') {
      return res.status(400).json({ error: 'Resolve conflict before approving' });
    }

    const saved = await applyAIUpdateApproval(update);
    res.json({ data: saved });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/updates/:id/reject', async (req, res, next) => {
  try {
    const saved = await prisma.aIUpdate.update({
      where: { id: req.params.id },
      data: { status: 'REJECTED', reviewedAt: new Date() },
    });
    res.json({ data: saved });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/conflicts', async (_req, res, next) => {
  try {
    const conflicts = await prisma.conflict.findMany({
      where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } },
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });
    res.json({ data: conflicts });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/conflicts/:id/resolve', async (req, res, next) => {
  try {
    const body = z
      .object({
        resolution: z.string().min(1),
        chosenValue: z.string().optional(),
        dismiss: z.boolean().optional(),
      })
      .parse(req.body);

    const conflict = await prisma.conflict.findUnique({ where: { id: req.params.id } });
    if (!conflict) return res.status(404).json({ error: 'Conflict not found' });

    if (body.chosenValue && conflict.entityType === 'Movie') {
      const data: Record<string, unknown> = {};
      if (conflict.field === 'releaseDate') data.releaseDate = new Date(body.chosenValue);
      else if (conflict.field === 'titleEn') data.titleEn = body.chosenValue;
      if (Object.keys(data).length) {
        await prisma.movie.update({ where: { id: conflict.entityId }, data });
      }
    }

    const saved = await prisma.conflict.update({
      where: { id: conflict.id },
      data: {
        status: body.dismiss ? 'DISMISSED' : 'RESOLVED',
        resolution: body.resolution,
        resolvedAt: new Date(),
      },
    });
    res.json({ data: saved });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/sources', async (_req, res, next) => {
  try {
    const sources = await prisma.source.findMany({
      include: { rateLimit: true, aliases: true },
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
    });
    res.json({ data: sources });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.post('/sources', async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1),
        url: z.string().url().optional().nullable(),
        type: z.string(),
        priority: z.number().int().min(1).max(5).default(3),
        reliabilityScore: z.number().min(0).max(1).default(0.5),
        official: z.boolean().default(false),
        verified: z.boolean().default(false),
        language: z.string().optional(),
        crawlAllowed: z.boolean().default(false),
      })
      .parse(req.body);

    const source = await prisma.source.create({
      data: {
        name: body.name,
        url: body.url ?? undefined,
        type: body.type as 'NEWS_PUBLICATION',
        priority: body.priority,
        reliability: body.reliabilityScore,
        reliabilityScore: body.reliabilityScore,
        official: body.official,
        verified: body.verified,
        language: body.language,
        crawlAllowed: body.crawlAllowed,
        active: true,
        enabled: true,
      },
    });
    res.status(201).json({ data: source });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.patch('/sources/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().optional(),
        url: z.string().nullable().optional(),
        priority: z.number().int().optional(),
        reliabilityScore: z.number().min(0).max(1).optional(),
        official: z.boolean().optional(),
        verified: z.boolean().optional(),
        active: z.boolean().optional(),
        enabled: z.boolean().optional(),
        crawlAllowed: z.boolean().optional(),
      })
      .parse(req.body);

    const source = await prisma.source.update({
      where: { id: req.params.id },
      data: {
        ...body,
        reliability: body.reliabilityScore,
      },
    });
    res.json({ data: source });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/candidates', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const candidates = await prisma.filmCandidate.findMany({
      where: status ? { status: status as 'DISCOVERED' } : undefined,
      orderBy: { discoveredAt: 'desc' },
      take: 100,
      include: { discoverySource: true, movie: { select: { id: true, slug: true, titleEn: true } } },
    });
    res.json({ data: candidates });
  } catch (e) {
    next(e);
  }
});

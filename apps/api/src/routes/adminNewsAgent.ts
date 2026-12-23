import { Router } from 'express';
import {
  auditPendingMovieTitles,
  backfillCatalogueFromNews,
  getNewsAgentStatus,
} from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';

export const adminNewsAgentRouter = Router();

adminNewsAgentRouter.get('/status', async (req, res, next) => {
  try {
    const limit =
      req.query.limit != null ? Number(req.query.limit) : undefined;
    const data = await getNewsAgentStatus(prisma, {
      limit: Number.isFinite(limit) ? limit : undefined,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/**
 * Bounded catalogue backfill for historical news with movieId null.
 * Reuses the same extract→match/create path as the live News Agent catalogue phase.
 * Body: { take?: number, before?: string, dryRun?: boolean, emitNotifications?: boolean }
 */
adminNewsAgentRouter.post('/catalogue-backfill', async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as {
      take?: number;
      before?: string;
      dryRun?: boolean;
      emitNotifications?: boolean;
    };
    const data = await backfillCatalogueFromNews(prisma, {
      take: body.take != null ? Number(body.take) : undefined,
      before: body.before ?? null,
      dryRun: Boolean(body.dryRun),
      emitNotifications: Boolean(body.emitNotifications),
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/**
 * Dry-run audit of suspicious PENDING_REVIEW titles (report only by default).
 * Body: { take?: number, dryRun?: boolean } — dryRun false only re-links news; never deletes.
 */
adminNewsAgentRouter.post('/pending-title-audit', async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as { take?: number; dryRun?: boolean };
    const data = await auditPendingMovieTitles(prisma, {
      take: body.take != null ? Number(body.take) : undefined,
      dryRun: body.dryRun !== false,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

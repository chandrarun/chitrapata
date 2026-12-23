import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  getAgentExecutionHistory,
  getManagedAgentStatus,
  isManagedAgentId,
  listManagedAgentStatuses,
  setAgentEnabled,
  stopFilmmakingAgent,
} from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import { requestYoutubeScraperStop } from '../lib/youtubeScraperRunner.js';

export const adminAgentsRouter = Router();

const listQuerySchema = z.object({
  enabled: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v == null ? undefined : v === 'true')),
  category: z.string().optional(),
  executionStatus: z.string().optional(),
  q: z.string().optional(),
});

adminAgentsRouter.get('/', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const data = await listManagedAgentStatuses(prisma, {
      enabled: query.enabled,
      category: query.category,
      executionStatus: query.executionStatus,
      q: query.q,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminAgentsRouter.get('/:agentId', async (req, res, next) => {
  try {
    const agentId = String(req.params.agentId);
    if (!isManagedAgentId(agentId)) {
      throw new HttpError(404, `Unknown agent "${agentId}"`);
    }
    const data = await getManagedAgentStatus(prisma, agentId);
    if (!data) throw new HttpError(404, `Unknown agent "${agentId}"`);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminAgentsRouter.get('/:agentId/executions', async (req, res, next) => {
  try {
    const agentId = String(req.params.agentId);
    if (!isManagedAgentId(agentId)) {
      throw new HttpError(404, `Unknown agent "${agentId}"`);
    }
    const limit =
      req.query.limit != null && Number.isFinite(Number(req.query.limit))
        ? Number(req.query.limit)
        : undefined;
    const data = await getAgentExecutionHistory(prisma, agentId, { limit });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

const enableBodySchema = z.object({
  note: z.string().max(500).optional().nullable(),
});

async function handleSetEnabled(
  req: Request,
  res: Response,
  next: NextFunction,
  enabled: boolean,
) {
  try {
    const agentId = String(req.params.agentId);
    if (!isManagedAgentId(agentId)) {
      throw new HttpError(404, `Unknown agent "${agentId}"`);
    }
    const body = enableBodySchema.parse(req.body ?? {});
    const admin = (req as Request & { admin?: { sub?: string } }).admin;
    const updatedById = typeof admin?.sub === 'string' ? admin.sub : null;

    const data = await setAgentEnabled(prisma, agentId, enabled, {
      updatedById,
      note: body.note ?? null,
    });

    // Cooperative stop for in-flight work when disabling (does not claim force-kill).
    let stopSignal: { agent: string; signaled: boolean; detail?: string } | null = null;
    if (!enabled && !data.unchanged) {
      if (agentId === 'filmmaking-agent') {
        const stopped = stopFilmmakingAgent();
        stopSignal = {
          agent: agentId,
          signaled: Boolean(stopped.stopped),
          detail: stopped.activeRunId
            ? `stopRequested for run ${stopped.activeRunId}`
            : 'no active run',
        };
      } else if (agentId === 'youtube-url-scraper') {
        try {
          const stopped = requestYoutubeScraperStop();
          stopSignal = {
            agent: agentId,
            signaled: true,
            detail: `stopRequested for run ${stopped.runId}`,
          };
        } catch {
          stopSignal = { agent: agentId, signaled: false, detail: 'no active run' };
        }
      }
    }

    res.json({ data: { ...data, stopSignal } });
  } catch (err) {
    next(err);
  }
}

adminAgentsRouter.post('/:agentId/enable', (req, res, next) => {
  void handleSetEnabled(req, res, next, true);
});

adminAgentsRouter.post('/:agentId/disable', (req, res, next) => {
  void handleSetEnabled(req, res, next, false);
});

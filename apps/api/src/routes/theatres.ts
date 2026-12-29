import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import {
  runDailyIntelligence,
  istDateString,
  istDayStart,
  daysAgoIst,
} from '@chitrapata/intelligence';

export const theatresRouter = Router();

function parseCity(q: unknown): string | undefined {
  return typeof q === 'string' && q.trim() ? q.trim() : undefined;
}

function parseDate(q: unknown): string {
  if (typeof q === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  return istDateString();
}

theatresRouter.get('/', async (req, res, next) => {
  try {
    const city = parseCity(req.query.city);
    const theatres = await prisma.theatre.findMany({
      where: {
        status: 'ACTIVE',
        ...(city
          ? {
              OR: [
                { city: { equals: city, mode: 'insensitive' } },
                { cityRef: { slug: city.toLowerCase() } },
                { cityRef: { nameEn: { equals: city, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: { cityRef: true },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
      take: 1000,
    });
    res.json({ data: theatres });
  } catch (e) {
    next(e);
  }
});

theatresRouter.get('/cities', async (_req, res, next) => {
  try {
    const cities = await prisma.city.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ data: cities });
  } catch (e) {
    next(e);
  }
});

theatresRouter.get('/:id', async (req, res, next) => {
  try {
    const theatre = await prisma.theatre.findFirst({
      where: {
        OR: [{ id: req.params.id }, { slug: req.params.id }],
      },
      include: { cityRef: true },
    });
    if (!theatre) return res.status(404).json({ error: 'Theatre not found' });
    res.json({ data: theatre });
  } catch (e) {
    next(e);
  }
});

theatresRouter.get('/:id/shows', async (req, res, next) => {
  try {
    const date = parseDate(req.query.date);
    const theatre = await prisma.theatre.findFirst({
      where: { OR: [{ id: req.params.id }, { slug: req.params.id }] },
    });
    if (!theatre) return res.status(404).json({ error: 'Theatre not found' });

    const shows = await prisma.theatreShow.findMany({
      where: {
        theatreId: theatre.id,
        showDate: istDayStart(date),
        availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
      },
      include: {
        movie: {
          select: {
            id: true,
            slug: true,
            titleEn: true,
            titleKn: true,
            posterUrl: true,
          },
        },
      },
      orderBy: { showTime: 'asc' },
    });
    res.json({ data: shows, meta: { date, theatreId: theatre.id } });
  } catch (e) {
    next(e);
  }
});

/** Mounted under /api/intelligence for daily triggers */
export const dailyIntelligenceHandlers = {
  run: async (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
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
  },
};

export function movieReleaseQueryHelpers() {
  return { istDateString, istDayStart, daysAgoIst, prisma };
}

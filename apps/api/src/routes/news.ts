import { Router } from 'express';
import { NewsCategory, Prisma } from '@prisma/client';
import { executeNewsAgentRun } from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';
import { requireAdmin } from '../middleware/auth.js';
import { createNewsFeedHandlers } from './newsFeed.js';

export const newsRouter = Router();

createNewsFeedHandlers(newsRouter);

/** Trigger News Agent ingest (C2A → collect → save). Admin only. */
newsRouter.post('/ingest', requireAdmin, async (req, res, next) => {
  try {
    const dryRun = req.query.dryRun === '1' || req.body?.dryRun === true;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? req.body?.limit ?? 25) || 25));
    const result = await executeNewsAgentRun(prisma, 'MANUAL', { dryRun, limit });
    if (result.skipped) {
      res.status(409).json({
        statusCode: 409,
        message: 'News agent is already running',
        data: { runId: result.runId, status: result.status },
      });
      return;
    }
    res.json({ data: { runId: result.runId, status: result.status, stats: result.stats } });
  } catch (err) {
    next(err);
  }
});

newsRouter.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const category = req.query.category as string | undefined;
    const q = (req.query.q as string | undefined)?.trim();
    const includeDemo = req.query.demo === '1' || req.query.demo === 'true';

    const where: Prisma.NewsArticleWhereInput = {};
    if (!includeDemo) where.isDemo = false;
    if (category && Object.values(NewsCategory).includes(category as NewsCategory)) {
      where.category = category as NewsCategory;
    }
    if (q) {
      where.OR = [
        { headlineEn: { contains: q, mode: 'insensitive' } },
        { headlineKn: { contains: q, mode: 'insensitive' } },
        { summaryEn: { contains: q, mode: 'insensitive' } },
      ];
    }

    let [total, data] = await Promise.all([
      prisma.newsArticle.count({ where }),
      prisma.newsArticle.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { publishedAt: 'desc' },
        include: { source: true, movie: true },
      }),
    ]);

    // Fallback to demos only when no curated articles exist
    if (total === 0 && !includeDemo) {
      const demoWhere: Prisma.NewsArticleWhereInput = { ...where, isDemo: true };
      [total, data] = await Promise.all([
        prisma.newsArticle.count({ where: demoWhere }),
        prisma.newsArticle.findMany({
          where: demoWhere,
          skip,
          take: pageSize,
          orderBy: { publishedAt: 'desc' },
          include: { source: true, movie: true },
        }),
      ]);
    }

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

newsRouter.get('/:slug', async (req, res, next) => {
  try {
    const article = await prisma.newsArticle.findUnique({
      where: { slug: req.params.slug },
      include: {
        source: true,
        movie: true,
        people: { include: { person: true } },
      },
    });
    if (!article) throw new HttpError(404, 'Article not found');
    res.json({ data: article });
  } catch (err) {
    next(err);
  }
});

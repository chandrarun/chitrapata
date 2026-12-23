import { Router } from 'express';
import { Prisma, ScriptType } from '@prisma/client';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';

export const scriptsRouter = Router();

scriptsRouter.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const type = req.query.type as string | undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const where: Prisma.ScriptWhereInput = {};
    if (type && Object.values(ScriptType).includes(type as ScriptType)) {
      where.type = type as ScriptType;
    }
    if (q) {
      where.OR = [
        { titleEn: { contains: q, mode: 'insensitive' } },
        { titleKn: { contains: q, mode: 'insensitive' } },
        { writers: { contains: q, mode: 'insensitive' } },
        { summaryEn: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.script.count({ where }),
      prisma.script.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }],
        include: {
          movie: { select: { slug: true, titleEn: true, titleKn: true, posterUrl: true } },
        },
      }),
    ]);

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

scriptsRouter.get('/:slug', async (req, res, next) => {
  try {
    const script = await prisma.script.findUnique({
      where: { slug: req.params.slug },
      include: {
        movie: { select: { slug: true, titleEn: true, titleKn: true, posterUrl: true, year: true } },
      },
    });
    if (!script) throw new HttpError(404, 'Script not found');
    res.json({ data: script });
  } catch (err) {
    next(err);
  }
});

import { Router } from 'express';
import { GalleryCategory, Prisma } from '@prisma/client';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';

export const galleryRouter = Router();

galleryRouter.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const category = req.query.category as string | undefined;
    const where: Prisma.GalleryWhereInput = {};
    if (category && Object.values(GalleryCategory).includes(category as GalleryCategory)) {
      where.category = category as GalleryCategory;
    }

    const [total, data] = await Promise.all([
      prisma.gallery.count({ where }),
      prisma.gallery.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
        include: { _count: { select: { images: true } } },
      }),
    ]);

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

galleryRouter.get('/:slug', async (req, res, next) => {
  try {
    const gallery = await prisma.gallery.findUnique({
      where: { slug: req.params.slug },
      include: {
        images: {
          orderBy: { sortOrder: 'asc' },
          include: { people: { include: { person: true } }, movie: true },
        },
      },
    });
    if (!gallery) throw new HttpError(404, 'Gallery not found');
    res.json({ data: gallery });
  } catch (err) {
    next(err);
  }
});

import { Router } from 'express';
import { PersonProfession, Prisma } from '@prisma/client';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';

export const peopleRouter = Router();

peopleRouter.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>, {
      maxPageSize: 500,
    });
    const profession = req.query.profession as string | undefined;
    const q = (req.query.q as string | undefined)?.trim();

    const where: Prisma.PersonWhereInput = {};
    if (profession && Object.values(PersonProfession).includes(profession as PersonProfession)) {
      where.roles = { some: { profession: profession as PersonProfession } };
    }
    if (q) {
      where.OR = [
        { nameEn: { contains: q, mode: 'insensitive' } },
        { nameKn: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.person.count({ where }),
      prisma.person.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ featured: 'desc' }, { nameEn: 'asc' }],
        include: {
          roles: true,
          _count: { select: { galleryImages: true, castCredits: true } },
        },
      }),
    ]);

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

peopleRouter.get('/:slug/social-accounts', async (req, res, next) => {
  try {
    const person = await prisma.person.findFirst({
      where: {
        OR: [{ slug: req.params.slug }, { id: req.params.slug }],
      },
      select: { id: true },
    });
    if (!person) throw new HttpError(404, 'Person not found');

    const accounts = await prisma.personSocialAccount.findMany({
      where: {
        personId: person.id,
        isActive: true,
        OR: [
          { verificationStatus: 'VERIFIED_OFFICIAL' },
          { verificationStatus: 'LIKELY_OFFICIAL', publicDisplayApproved: true },
        ],
      },
      orderBy: [{ platform: 'asc' }],
    });

    res.json({
      data: accounts.map((a) => ({
        platform: a.platform,
        handle: a.handle,
        profileUrl: a.profileUrl,
        verificationStatus: a.verificationStatus,
        confidenceScore: a.confidenceScore != null ? Number(a.confidenceScore) : null,
        displayName: a.displayName,
        officialBadge: a.verificationStatus === 'VERIFIED_OFFICIAL',
      })),
    });
  } catch (err) {
    next(err);
  }
});

peopleRouter.get('/:slug', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({
      where: { slug: req.params.slug },
      include: {
        roles: true,
        castCredits: { include: { movie: true }, orderBy: { movie: { year: 'desc' } } },
        crewCredits: { include: { movie: true }, orderBy: { movie: { year: 'desc' } } },
        news: { include: { news: true }, take: 10 },
        galleryImages: {
          include: { image: true },
          orderBy: { image: { sortOrder: 'asc' } },
          take: 60,
        },
        interviews: true,
      },
    });
    if (!person) throw new HttpError(404, 'Person not found');
    res.json({ data: person });
  } catch (err) {
    next(err);
  }
});

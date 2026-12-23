import { Router } from 'express';
import { prisma } from '../prisma.js';

export const searchRouter = Router();

searchRouter.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length < 2) {
      res.json({
        data: { movies: [], people: [], news: [], gallery: [], filmmaking: [] },
        query: q,
      });
      return;
    }

    const [movies, people, news, gallery, filmmaking] = await Promise.all([
      prisma.movie.findMany({
        where: {
          publicationStatus: 'PUBLIC',
          OR: [
            { titleEn: { contains: q, mode: 'insensitive' } },
            { titleKn: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 24,
        select: {
          id: true,
          slug: true,
          titleEn: true,
          titleKn: true,
          posterUrl: true,
          year: true,
        },
      }),
      prisma.person.findMany({
        where: {
          OR: [
            { nameEn: { contains: q, mode: 'insensitive' } },
            { nameKn: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 24,
        include: { roles: true },
      }),
      prisma.newsArticle.findMany({
        where: {
          OR: [
            { headlineEn: { contains: q, mode: 'insensitive' } },
            { headlineKn: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 12,
      }),
      prisma.gallery.findMany({
        where: {
          OR: [
            { titleEn: { contains: q, mode: 'insensitive' } },
            { titleKn: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 8,
      }),
      prisma.filmmakingVideo.findMany({
        where: {
          status: 'APPROVED',
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { titleEn: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { channelName: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 12,
        select: {
          id: true,
          slug: true,
          title: true,
          thumbnailUrl: true,
          departments: {
            take: 1,
            include: { department: { select: { nameEn: true } } },
          },
        },
      }),
    ]);

    const qLower = q.toLowerCase();
    const rankName = (name: string) => {
      const n = name.toLowerCase();
      if (n === qLower) return 0;
      if (n.startsWith(qLower)) return 1;
      if (n.includes(` ${qLower}`)) return 2;
      return 3;
    };

    movies.sort(
      (a, b) =>
        rankName(a.titleEn) - rankName(b.titleEn) || a.titleEn.localeCompare(b.titleEn),
    );
    people.sort(
      (a, b) =>
        rankName(a.nameEn) - rankName(b.nameEn) || a.nameEn.localeCompare(b.nameEn),
    );

    res.json({
      data: {
        movies: movies.slice(0, 8),
        people: people.slice(0, 8),
        news: news.slice(0, 8),
        gallery: gallery.slice(0, 8),
        filmmaking: filmmaking.slice(0, 8).map((v) => ({
          id: v.id,
          slug: v.slug,
          title: v.title,
          thumbnailUrl: v.thumbnailUrl,
          departmentNameEn: v.departments[0]?.department.nameEn ?? null,
        })),
      },
      query: q,
    });
  } catch (err) {
    next(err);
  }
});

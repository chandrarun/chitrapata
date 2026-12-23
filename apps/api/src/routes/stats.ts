import { Router } from 'express';
import { MovieStatus } from '@prisma/client';
import { prisma } from '../prisma.js';

export const statsRouter = Router();

statsRouter.get('/cinema-today', async (_req, res, next) => {
  try {
    const now = new Date();
    const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [nowShowing, shooting, announced, postProduction, releasingThisWeek, trending] =
      await Promise.all([
        prisma.movie.count({ where: { status: { in: [MovieStatus.THEATRICAL, MovieStatus.RELEASED] } } }),
        prisma.movie.count({ where: { status: { in: [MovieStatus.SHOOTING, MovieStatus.SHOOTING_COMPLETED] } } }),
        prisma.movie.count({ where: { status: MovieStatus.ANNOUNCED } }),
        prisma.movie.count({ where: { status: MovieStatus.POST_PRODUCTION } }),
        prisma.movie.count({
          where: {
            OR: [
              { releaseDate: { gte: now, lte: weekLater } },
              { expectedRelease: { gte: now, lte: weekLater } },
            ],
          },
        }),
        prisma.newsArticle.count({
          where: { publishedAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
        }),
      ]);

    res.json({
      data: {
        nowShowing,
        shooting,
        announced,
        postProduction,
        releasingThisWeek,
        trending,
      },
    });
  } catch (err) {
    next(err);
  }
});

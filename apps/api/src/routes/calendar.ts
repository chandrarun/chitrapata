import { Router } from 'express';
import { MovieStatus, Prisma } from '@prisma/client';
import { prisma } from '../prisma.js';

export const calendarRouter = Router();

const RELEASED_STATUSES: MovieStatus[] = [
  MovieStatus.RELEASED,
  MovieStatus.THEATRICAL,
  MovieStatus.OTT,
  MovieStatus.COMPLETED,
];

type CalendarItem = {
  id: string;
  titleEn: string;
  titleKn: string | null;
  date: string;
  eventType: string;
  description: string | null;
  movie: {
    id: string;
    slug: string;
    titleEn: string;
    titleKn: string | null;
    posterUrl: string | null;
    status: MovieStatus;
    year: number | null;
  } | null;
  source: 'event' | 'movie';
};

function monthBounds(month: string): { start: Date; end: Date } {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const mon = Number(monthStr);
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));
  return { start, end };
}

function releaseDay(movie: {
  verifiedReleaseDate: Date | null;
  releaseDate: Date | null;
  expectedRelease: Date | null;
}): Date | null {
  return movie.verifiedReleaseDate ?? movie.releaseDate ?? movie.expectedRelease ?? null;
}

calendarRouter.get('/', async (req, res, next) => {
  try {
    const month = (req.query.month as string | undefined) ?? new Date().toISOString().slice(0, 7);
    const { start, end } = monthBounds(month);

    const dateInMonth: Prisma.DateTimeFilter = { gte: start, lt: end };

    const [events, movieCandidates] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: {
          date: dateInMonth,
          OR: [{ movieId: null }, { movie: { isDemo: false } }],
        },
        orderBy: { date: 'asc' },
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              titleEn: true,
              titleKn: true,
              posterUrl: true,
              status: true,
              year: true,
            },
          },
        },
      }),
      prisma.movie.findMany({
        where: {
          industry: 'KANNADA_CINEMA',
          isDemo: false,
          OR: [
            { verifiedReleaseDate: dateInMonth },
            { releaseDate: dateInMonth },
            { expectedRelease: dateInMonth },
          ],
        },
        select: {
          id: true,
          slug: true,
          titleEn: true,
          titleKn: true,
          posterUrl: true,
          status: true,
          year: true,
          releaseDate: true,
          verifiedReleaseDate: true,
          expectedRelease: true,
        },
      }),
    ]);

    const movies = movieCandidates.filter((m) => {
      const day = releaseDay(m);
      return day != null && day >= start && day < end;
    });

    const items: CalendarItem[] = [];
    const movieIdsFromEvents = new Set<string>();

    for (const e of events) {
      if (e.movieId) movieIdsFromEvents.add(e.movieId);
      items.push({
        id: e.id,
        titleEn: e.titleEn,
        titleKn: e.titleKn,
        date: e.date.toISOString(),
        eventType: e.eventType,
        description: e.description,
        movie: e.movie,
        source: 'event',
      });
    }

    for (const movie of movies) {
      // Prefer explicit calendar events when present for the same film
      if (movieIdsFromEvents.has(movie.id)) continue;
      const day = releaseDay(movie);
      if (!day) continue;
      const isReleased = RELEASED_STATUSES.includes(movie.status);
      items.push({
        id: `movie-release-${movie.id}`,
        titleEn: movie.titleEn,
        titleKn: movie.titleKn,
        date: day.toISOString(),
        eventType: 'RELEASE',
        description: isReleased ? 'Theatrical release' : 'Upcoming release',
        movie: {
          id: movie.id,
          slug: movie.slug,
          titleEn: movie.titleEn,
          titleKn: movie.titleKn,
          posterUrl: movie.posterUrl,
          status: movie.status,
          year: movie.year,
        },
        source: 'movie',
      });
    }

    items.sort((a, b) => a.date.localeCompare(b.date) || a.titleEn.localeCompare(b.titleEn));

    res.json({ data: items, meta: { month, view: req.query.view ?? 'list', count: items.length } });
  } catch (err) {
    next(err);
  }
});

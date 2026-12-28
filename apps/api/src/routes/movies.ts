import { Router } from 'express';
import { MovieStatus, Prisma, VideoReviewStatus } from '@prisma/client';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';
import { daysAgoIst, istDateString, istDayStart } from '@chitrapata/intelligence';

export const moviesRouter = Router();

/** Public catalogue: only PUBLIC movies (PENDING_REVIEW / REJECTED hidden). */
const publicCatalogueWhere = { publicationStatus: 'PUBLIC' as const };

const RELEASING_SOON_DAYS = 90;

const movieCardSelect = {
  id: true,
  slug: true,
  titleEn: true,
  titleKn: true,
  posterUrl: true,
  backdropUrl: true,
  status: true,
  theatricalStatus: true,
  releaseDate: true,
  verifiedReleaseDate: true,
  year: true,
  language: true,
  industry: true,
  verificationStatus: true,
  theatricalReleaseVerified: true,
  posters: {
    select: { id: true, url: true, isPrimary: true, sortOrder: true },
    orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }],
  },
} as const;

function parseDateParam(q: unknown): string {
  if (typeof q === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  return istDateString();
}

moviesRouter.get('/years', async (_req, res, next) => {
  try {
    const startCfg = await prisma.intelligenceConfig.findUnique({
      where: { key: 'kannada_cinema_start_year' },
    });
    const startYear =
      typeof (startCfg?.value as { year?: number } | null)?.year === 'number'
        ? (startCfg!.value as { year: number }).year
        : 1934;

    const rows = await prisma.movie.groupBy({
      by: ['year'],
      where: {
        industry: 'KANNADA_CINEMA',
        ...publicCatalogueWhere,
        year: { not: null },
      },
      _count: { _all: true },
      orderBy: { year: 'desc' },
    });
    const currentYear = new Date().getFullYear();
    const countByYear = new Map(
      rows.filter((r) => r.year != null).map((r) => [r.year as number, r._count._all]),
    );
    // Full talkie-era span so the filter always lists every year
    const years: { year: number; count: number }[] = [];
    let total = 0;
    const latestYear = Math.max(currentYear, ...countByYear.keys());
    for (let y = latestYear; y >= startYear; y--) {
      const count = countByYear.get(y) ?? 0;
      total += count;
      years.push({ year: y, count });
    }
    res.json({
      data: years,
      meta: {
        currentYear,
        startYear,
        total,
        talkieEraNote: 'Kannada talkie cinema from Sati Sulochana (1934)',
      },
    });
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/released-today', async (req, res, next) => {
  try {
    const date = parseDateParam(req.query.date);
    const day = istDayStart(date);
    const data = await prisma.movie.findMany({
      where: {
        industry: 'KANNADA_CINEMA',
        ...publicCatalogueWhere,
        OR: [
          { theatricalStatus: 'RELEASED_TODAY', verifiedReleaseDate: day },
          { verifiedReleaseDate: day, theatricalReleaseVerified: true },
        ],
      },
      select: movieCardSelect,
      orderBy: { titleEn: 'asc' },
      take: 50,
    });
    res.json({ data, meta: { date } });
  } catch (err) {
    next(err);
  }
});

/** Running Today — TheatreShow evidence only; never releaseDate alone. */
moviesRouter.get('/running-today', async (req, res, next) => {
  try {
    const date = parseDateParam(req.query.date);
    const day = istDayStart(date);
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;

    const shows = await prisma.theatreShow.findMany({
      where: {
        showDate: day,
        availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
        movie: publicCatalogueWhere,
        ...(city
          ? {
              theatre: {
                OR: [
                  { city: { equals: city, mode: 'insensitive' } },
                  { cityRef: { slug: city.toLowerCase() } },
                  { cityRef: { nameEn: { equals: city, mode: 'insensitive' } } },
                ],
              },
            }
          : {}),
      },
      include: {
        theatre: { include: { cityRef: true } },
        movie: { select: movieCardSelect },
      },
      orderBy: [{ showTime: 'asc' }],
    });

    const byMovie = new Map<
      string,
      {
        movie: NonNullable<(typeof shows)[0]['movie']>;
        theatres: { id: string; name: string; city: string; slug: string }[];
        nextShow: { showTime: string; theatreName: string; bookingUrl: string | null } | null;
        showCount: number;
      }
    >();

    for (const s of shows) {
      if (!s.movie) continue;
      const entry = byMovie.get(s.movie.id) ?? {
        movie: s.movie,
        theatres: [],
        nextShow: null,
        showCount: 0,
      };
      entry.showCount += 1;
      if (!entry.theatres.some((t) => t.id === s.theatreId)) {
        entry.theatres.push({
          id: s.theatre.id,
          name: s.theatre.name,
          city: s.theatre.city,
          slug: s.theatre.slug,
        });
      }
      if (!entry.nextShow) {
        entry.nextShow = {
          showTime: s.showTime,
          theatreName: s.theatre.name,
          bookingUrl: s.bookingUrl,
        };
      }
      byMovie.set(s.movie.id, entry);
    }

    res.json({
      data: [...byMovie.values()].map((v) => ({
        ...v.movie,
        theatreCount: v.theatres.length,
        theatres: v.theatres,
        nextShow: v.nextShow,
        showCount: v.showCount,
      })),
      meta: { date, city: city ?? null },
    });
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/upcoming', async (req, res, next) => {
  try {
    const date = parseDateParam(req.query.date);
    const day = istDayStart(date);
    const movies = await prisma.movie.findMany({
      where: {
        industry: 'KANNADA_CINEMA',
        ...publicCatalogueWhere,
        OR: [
          { releaseDate: { gt: day } },
          { verifiedReleaseDate: { gt: day } },
          { theatricalStatus: 'UPCOMING' },
        ],
      },
      select: movieCardSelect,
      orderBy: [{ releaseDate: 'asc' }, { titleEn: 'asc' }],
      take: 100,
    });

    const weekEnd = daysAgoIst(-7, day);
    const twoWeek = daysAgoIst(-14, day);
    const y = Number(date.slice(0, 4));
    const m = Number(date.slice(5, 7));
    const monthEnd = new Date(Date.UTC(y, m, 0, 18, 30));
    const nextMonthEnd = new Date(Date.UTC(y, m + 1, 0, 18, 30));

    const groups = {
      thisWeek: [] as typeof movies,
      nextWeek: [] as typeof movies,
      thisMonth: [] as typeof movies,
      nextMonth: [] as typeof movies,
      later: [] as typeof movies,
    };

    for (const movie of movies) {
      const rd = movie.verifiedReleaseDate ?? movie.releaseDate;
      if (!rd) {
        groups.later.push(movie);
        continue;
      }
      if (rd <= weekEnd) groups.thisWeek.push(movie);
      else if (rd <= twoWeek) groups.nextWeek.push(movie);
      else if (rd <= monthEnd) groups.thisMonth.push(movie);
      else if (rd <= nextMonthEnd) groups.nextMonth.push(movie);
      else groups.later.push(movie);
    }

    res.json({ data: movies, groups, meta: { date } });
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/recently-released', async (req, res, next) => {
  try {
    const date = parseDateParam(req.query.date);
    const days = Math.min(30, Math.max(1, Number(req.query.days ?? 7)));
    const day = istDayStart(date);
    const since = daysAgoIst(days, day);

    const data = await prisma.movie.findMany({
      where: {
        industry: 'KANNADA_CINEMA',
        ...publicCatalogueWhere,
        OR: [
          { verifiedReleaseDate: { gte: since, lte: day } },
          { releaseDate: { gte: since, lte: day }, verificationStatus: 'CONFIRMED' },
        ],
      },
      select: movieCardSelect,
      orderBy: [{ verifiedReleaseDate: 'desc' }, { releaseDate: 'desc' }],
      take: 50,
    });
    res.json({ data, meta: { date, days } });
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/:id/showtimes', async (req, res, next) => {
  try {
    // Only treat as showtimes if path looks like uuid or we find movie — avoid capturing "released-today"
    const date = parseDateParam(req.query.date);
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;
    const movie = await prisma.movie.findFirst({
      where: {
        OR: [{ id: req.params.id }, { slug: req.params.id }],
        ...publicCatalogueWhere,
      },
      select: { id: true, slug: true, titleEn: true },
    });
    if (!movie) throw new HttpError(404, 'Movie not found');

    const shows = await prisma.theatreShow.findMany({
      where: {
        movieId: movie.id,
        showDate: istDayStart(date),
        availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
        ...(city
          ? {
              theatre: {
                OR: [
                  { city: { equals: city, mode: 'insensitive' } },
                  { cityRef: { nameEn: { equals: city, mode: 'insensitive' } } },
                ],
              },
            }
          : {}),
      },
      include: { theatre: { include: { cityRef: true } } },
      orderBy: [{ showTime: 'asc' }],
    });
    res.json({ data: shows, meta: { date, movieId: movie.id, city: city ?? null } });
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const status = req.query.status as string | undefined;
    const genre = req.query.genre as string | undefined;
    const yearRaw = typeof req.query.year === 'string' ? req.query.year.trim() : '';
    const year =
      yearRaw && yearRaw !== 'all' && Number.isFinite(Number(yearRaw))
        ? Number(yearRaw)
        : undefined;
    const yearFromRaw = typeof req.query.yearFrom === 'string' ? Number(req.query.yearFrom) : NaN;
    const yearToRaw = typeof req.query.yearTo === 'string' ? Number(req.query.yearTo) : NaN;
    const yearFrom = Number.isFinite(yearFromRaw) ? yearFromRaw : undefined;
    const yearTo = Number.isFinite(yearToRaw) ? yearToRaw : undefined;
    const month = req.query.month ? Number(req.query.month) : undefined;
    const q = (req.query.q as string | undefined)?.trim();
    const theatricalStatus = req.query.theatricalStatus as string | undefined;

    const where: Prisma.MovieWhereInput = {
      industry: 'KANNADA_CINEMA',
      ...publicCatalogueWhere,
    };
    if (status) {
      const releasedStatuses: MovieStatus[] = [
        MovieStatus.RELEASED,
        MovieStatus.THEATRICAL,
        MovieStatus.OTT,
        MovieStatus.COMPLETED,
      ];
      const upcomingKey = status.toUpperCase();
      if (upcomingKey === 'UPCOMING' || upcomingKey === 'READY') {
        where.status = { notIn: releasedStatuses };
      } else if (upcomingKey === 'RELEASED') {
        where.status = { in: releasedStatuses };
      } else if (Object.values(MovieStatus).includes(status as MovieStatus)) {
        where.status = status as MovieStatus;
      }
    }
    if (theatricalStatus) {
      where.theatricalStatus = theatricalStatus as never;
    }
    if (yearFrom != null || yearTo != null) {
      where.year = {
        ...(yearFrom != null ? { gte: yearFrom } : {}),
        ...(yearTo != null ? { lte: yearTo } : {}),
      };
    } else if (year != null) {
      where.year = year;
      if (month && month >= 1 && month <= 12) {
        const mm = String(month).padStart(2, '0');
        const start = new Date(`${year}-${mm}-01T00:00:00.000Z`);
        const endMonth = month === 12 ? 1 : month + 1;
        const endYear = month === 12 ? year + 1 : year;
        const end = new Date(
          `${endYear}-${String(endMonth).padStart(2, '0')}-01T00:00:00.000Z`,
        );
        where.OR = [
          { releaseDate: { gte: start, lt: end } },
          { verifiedReleaseDate: { gte: start, lt: end } },
        ];
      }
    }
    if (genre) {
      where.genres = { some: { genre: { slug: genre } } };
    }
    if (q) {
      const textMatch: Prisma.MovieWhereInput = {
        OR: [
          { titleEn: { contains: q, mode: 'insensitive' } },
          { titleKn: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
        ],
      };
      if (where.OR) {
        where.AND = [{ OR: where.OR }, textMatch];
        delete where.OR;
      } else {
        Object.assign(where, textMatch);
      }
    }

    const include = {
      genres: { include: { genre: true } },
      cast: { include: { person: true }, orderBy: { billing: 'asc' }, take: 4 },
      posters: {
        select: { id: true, url: true, isPrimary: true, sortOrder: true },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
      },
    } satisfies Prisma.MovieInclude;

    const sort = req.query.sort as string | undefined;
    if (sort === 'releasing-soon') {
      const today = istDayStart();
      const horizon = new Date(today.getTime() + RELEASING_SOON_DAYS * 24 * 60 * 60 * 1000);
      const window = { gte: today, lte: horizon };
      const candidates = await prisma.movie.findMany({
        where: {
          AND: [
            where,
            {
              status: {
                notIn: [MovieStatus.RELEASED, MovieStatus.THEATRICAL, MovieStatus.OTT, MovieStatus.COMPLETED],
              },
              OR: [{ verifiedReleaseDate: window }, { releaseDate: window }, { expectedRelease: window }],
            },
          ],
        },
        include,
      });
      const upcoming = candidates
        .map((movie) => ({
          movie,
          date: movie.verifiedReleaseDate ?? movie.releaseDate ?? movie.expectedRelease,
        }))
        .filter((c): c is typeof c & { date: Date } => c.date != null && c.date >= today && c.date <= horizon)
        .sort((a, b) => a.date.getTime() - b.date.getTime() || a.movie.titleEn.localeCompare(b.movie.titleEn))
        .map((c) => c.movie);
      res.json(paginate(upcoming.slice(skip, skip + pageSize), upcoming.length, page, pageSize));
      return;
    }

    const orderBy: Prisma.MovieOrderByWithRelationInput[] =
      sort === 'recent'
        ? [{ createdAt: 'desc' }, { id: 'desc' }]
        : [
            { year: { sort: 'desc', nulls: 'last' } },
            { releaseDate: { sort: 'desc', nulls: 'last' } },
            { titleEn: 'asc' },
          ];

    const [total, data] = await Promise.all([
      prisma.movie.count({ where }),
      prisma.movie.findMany({ where, skip, take: pageSize, orderBy, include }),
    ]);

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

moviesRouter.get('/:slug', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findFirst({
      where: { slug: req.params.slug, ...publicCatalogueWhere },
      include: {
        genres: { include: { genre: true } },
        cast: { include: { person: true }, orderBy: { billing: 'asc' } },
        crew: { include: { person: true } },
        productionCompanies: { include: { company: true } },
        timeline: { orderBy: { sortOrder: 'asc' } },
        movieEvents: { orderBy: { occurredAt: 'asc' } },
        news: { orderBy: { publishedAt: 'desc' }, take: 8 },
        galleryImages: { orderBy: { sortOrder: 'asc' }, take: 24 },
        videos: { where: { reviewStatus: VideoReviewStatus.APPROVED }, orderBy: { createdAt: 'desc' } },
        posters: {
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        calendarEvents: { orderBy: { date: 'asc' } },
        theatreShows: {
          where: {
            showDate: istDayStart(),
            availabilityStatus: { in: ['AVAILABLE', 'SOLD_OUT', 'UNKNOWN'] },
          },
          include: { theatre: true },
          take: 40,
        },
      },
    });
    if (!movie) throw new HttpError(404, 'Movie not found');
    res.json({ data: movie });
  } catch (err) {
    next(err);
  }
});

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import multer from 'multer';
import {
  MovieStatus,
  PersonProfession,
  Prisma,
  ScriptType,
  VerificationStatus,
  VideoReviewStatus,
  VideoType,
} from '@prisma/client';
import { z } from 'zod';
import { emitNotification } from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { deleteRemoteUpload, persistUploadedFiles } from '../lib/uploadStorage.js';

export const adminRouter = Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadsRoot = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim())
  : path.resolve(__dirname, '../../uploads');
export const scriptsUploadDir = path.join(uploadsRoot, 'scripts');
export const postersUploadDir = path.join(uploadsRoot, 'posters');
export const peoplePhotosUploadDir = path.join(uploadsRoot, 'people');

fs.mkdirSync(scriptsUploadDir, { recursive: true });
fs.mkdirSync(postersUploadDir, { recursive: true });
fs.mkdirSync(peoplePhotosUploadDir, { recursive: true });

function slugify(input: string): string {
  const base = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || `script-${Date.now()}`;
}

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      return (
        u.searchParams.get('v') ||
        u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ||
        null
      );
    }
  } catch {
    /* ignore */
  }
  return null;
}

function youtubeThumbUrl(key: string) {
  return `https://img.youtube.com/vi/${key}/hqdefault.jpg`;
}

async function uniqueScriptSlug(base: string): Promise<string> {
  let slug = base;
  let n = 2;
  while (await prisma.script.findUnique({ where: { slug } })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, scriptsUploadDir),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]+/g, '-').toLowerCase();
    const stamp = Date.now();
    cb(null, `${stamp}-${safe.endsWith('.pdf') ? safe : `${safe}.pdf`}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 40 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!ok) {
      cb(new Error('Only PDF files are allowed'));
      return;
    }
    cb(null, true);
  },
});

const posterStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, postersUploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  },
});

const uploadPoster = multer({
  storage: posterStorage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed'));
      return;
    }
    cb(null, true);
  },
});

const peoplePhotoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, peoplePhotosUploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  },
});

const uploadPeoplePhoto = multer({
  storage: peoplePhotoStorage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed'));
      return;
    }
    cb(null, true);
  },
});

async function uniquePersonSlug(
  base: string,
  db: Prisma.TransactionClient = prisma,
): Promise<string> {
  let slug = slugify(base) || `person-${Date.now()}`;
  let n = 0;
  while (await db.person.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base)}-${n}`;
  }
  return slug;
}

async function uniqueMovieSlug(base: string): Promise<string> {
  let slug = slugify(base) || `film-${Date.now()}`;
  let n = 0;
  while (await prisma.movie.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base).slice(0, 70)}-${n}`;
  }
  return slug;
}

const movieCreateBody = z.object({
  titleEn: z.string().min(1).max(300),
  titleKn: z.string().max(300).nullable().optional(),
  synopsisEn: z.string().max(20000).nullable().optional(),
  year: z.number().int().min(1930).max(2100).nullable().optional(),
  releaseDate: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v == null ? null : v)),
  status: z.nativeEnum(MovieStatus).optional(),
  certification: z.string().max(20).nullable().optional(),
  runtimeMinutes: z.number().int().min(1).max(600).nullable().optional(),
});

const ACTING_PROFESSIONS: PersonProfession[] = [PersonProfession.ACTOR, PersonProfession.ACTRESS];

/**
 * Find a person by id, slug, or exact (case-insensitive) English name; create them in the
 * People directory when no match exists. When `profession` is given, the person also gets
 * that role so they appear under the matching People filter.
 */
async function resolvePersonId(
  opts: {
    personId?: string | null;
    personSlug?: string | null;
    personName?: string | null;
    profession?: PersonProfession | null;
  },
  db: Prisma.TransactionClient = prisma,
): Promise<string> {
  let personId: string | null = null;
  if (opts.personId) {
    personId = (await db.person.findUnique({ where: { id: opts.personId } }))?.id ?? null;
  }
  if (!personId && opts.personSlug) {
    personId = (await db.person.findUnique({ where: { slug: opts.personSlug } }))?.id ?? null;
  }
  if (!personId) {
    const name = opts.personName?.trim();
    if (!name) throw new HttpError(400, 'personId, personSlug, or personName is required');
    const existing = await db.person.findFirst({
      where: { nameEn: { equals: name, mode: 'insensitive' } },
    });
    personId =
      existing?.id ??
      (
        await db.person.create({
          data: { slug: await uniquePersonSlug(name, db), nameEn: name, isDemo: false },
        })
      ).id;
  }

  if (opts.profession) {
    const roles = await db.personRole.findMany({ where: { personId } });
    // An actress credited in a cast row keeps ACTRESS rather than also gaining ACTOR.
    const alreadyCovered =
      roles.some((r) => r.profession === opts.profession) ||
      (ACTING_PROFESSIONS.includes(opts.profession) &&
        roles.some((r) => ACTING_PROFESSIONS.includes(r.profession)));
    if (!alreadyCovered) {
      await db.personRole.create({
        data: { personId, profession: opts.profession, isPrimary: roles.length === 0 },
      });
    }
  }
  return personId;
}

const movieUpdateBody = z.object({
  titleEn: z.string().min(1).max(300).optional(),
  titleKn: z.string().max(300).nullable().optional(),
  synopsisEn: z.string().max(20000).nullable().optional(),
  synopsisKn: z.string().max(20000).nullable().optional(),
  posterUrl: z.union([z.string().min(1), z.literal(''), z.null()]).optional(),
  backdropUrl: z.union([z.string().min(1), z.literal(''), z.null()]).optional(),
  status: z.nativeEnum(MovieStatus).optional(),
  year: z.number().int().min(1930).max(2100).nullable().optional(),
  /** Calendar date YYYY-MM-DD, or null to clear. */
  releaseDate: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  certification: z.string().max(20).nullable().optional(),
  runtimeMinutes: z
    .union([z.number().int().min(1).max(600), z.null(), z.literal(0)])
    .optional()
    .transform((v) => (v === 0 ? null : v)),
  trailerUrl: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
  trailerTitleEn: z.string().max(200).optional(),
  teaserUrl: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
  titleAnnouncementUrl: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
  fullMovieUrl: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
  fullMovieTitleEn: z.string().max(200).optional(),
  cast: z
    .array(
      z.object({
        personId: z.string().optional(),
        personSlug: z.string().optional(),
        personName: z.string().optional(),
        /** Used when the person is new or has no acting role yet. */
        profession: z.enum(['ACTOR', 'ACTRESS']).optional(),
        character: z.string().max(200).nullable().optional(),
        billing: z.number().int().optional(),
      }),
    )
    .optional(),
  crew: z
    .array(
      z.object({
        personId: z.string().optional(),
        personSlug: z.string().optional(),
        personName: z.string().optional(),
        role: z.nativeEnum(PersonProfession),
        credit: z.string().max(200).nullable().optional(),
      }),
    )
    .optional(),
});

const trailerBody = z.object({
  movieSlug: z.string().min(1),
  url: z.string().url(),
  titleEn: z.string().min(1).max(200).optional(),
  titleKn: z.string().max(200).optional().nullable(),
  type: z.nativeEnum(VideoType).optional(),
});

adminRouter.get('/movies', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const publicationStatus =
      typeof req.query.publicationStatus === 'string' ? req.query.publicationStatus.trim() : '';
    const where: Prisma.MovieWhereInput = {};
    if (q) {
      where.OR = [
        { titleEn: { contains: q, mode: 'insensitive' } },
        { titleKn: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (
      publicationStatus === 'PUBLIC' ||
      publicationStatus === 'PENDING_REVIEW' ||
      publicationStatus === 'REJECTED'
    ) {
      where.publicationStatus = publicationStatus;
    }

    const [total, data] = await Promise.all([
      prisma.movie.count({ where }),
      prisma.movie.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ year: 'desc' }, { titleEn: 'asc' }],
        select: {
          id: true,
          slug: true,
          titleEn: true,
          titleKn: true,
          year: true,
          releaseDate: true,
          verifiedReleaseDate: true,
          posterUrl: true,
          status: true,
          publicationStatus: true,
          tmdbId: true,
          _count: { select: { videos: true, scripts: true } },
        },
      }),
    ]);

    // For pending creates, attach discovery source labels from Evidence (create / releaseDate).
    let enriched = data;
    if (publicationStatus === 'PENDING_REVIEW' && data.length > 0) {
      const ids = data.map((m) => m.id);
      const evidence = await prisma.evidence.findMany({
        where: {
          entityType: 'Movie',
          entityId: { in: ids },
          fieldName: { in: ['canonicalTitle', 'movie.create', 'releaseDate'] },
        },
        select: {
          entityId: true,
          fieldName: true,
          sourceUrl: true,
          evidenceText: true,
          source: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      const byMovie = new Map<
        string,
        { discoverySources: string[]; releaseDateSources: string[] }
      >();
      for (const e of evidence) {
        const row = byMovie.get(e.entityId) ?? {
          discoverySources: [],
          releaseDateSources: [],
        };
        const label = e.source?.name ?? e.evidenceText?.match(/\(([^)]+)\)/)?.[1] ?? null;
        if (!label) {
          byMovie.set(e.entityId, row);
          continue;
        }
        const bucket =
          e.fieldName === 'releaseDate' ? row.releaseDateSources : row.discoverySources;
        if (!bucket.includes(label)) bucket.push(label);
        byMovie.set(e.entityId, row);
      }
      enriched = data.map((m) => {
        const meta = byMovie.get(m.id);
        return {
          ...m,
          reviewAction: 'CREATE_NEW_RECORD' as const,
          reviewActionLabel: 'Create new catalogue record',
          discoverySources: meta?.discoverySources ?? [],
          releaseDateSources: meta?.releaseDateSources ?? [],
        };
      });
    }

    res.json(paginate(enriched, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

type PendingPublicationMovie = {
  id: string;
  slug: string;
  titleEn: string;
  posterUrl: string | null;
  verificationStatus: VerificationStatus;
};

async function applyPublicationAction(
  movie: PendingPublicationMovie,
  action: 'approve' | 'reject',
) {
  const nextStatus = action === 'approve' ? 'PUBLIC' : 'REJECTED';
  const updated = await prisma.movie.update({
    where: { id: movie.id },
    data: { publicationStatus: nextStatus },
    select: { id: true, slug: true, publicationStatus: true },
  });

  // NEW_MOVIE only when publicly listed — never on pending create or reject.
  if (action === 'approve') {
    void emitNotification(prisma, {
      type: 'NEW_MOVIE',
      message: `${movie.titleEn} is now listed in the public catalogue.`,
      entityType: 'MOVIE',
      entityId: movie.id,
      entitySlug: movie.slug,
      entityLabel: movie.titleEn,
      imageUrl: movie.posterUrl,
      verificationStatus: movie.verificationStatus,
    });
  }

  return updated;
}

/** Manual catalogue create — PUBLIC immediately (admin-authored, not agent-gated). */
adminRouter.post('/movies', async (req, res, next) => {
  try {
    const body = movieCreateBody.parse(req.body ?? {});
    const titleEn = body.titleEn.trim();
    const releaseDate = body.releaseDate
      ? new Date(`${body.releaseDate}T12:00:00.000Z`)
      : null;
    const year =
      body.year ??
      (body.releaseDate ? Number(body.releaseDate.slice(0, 4)) : null);

    const duplicate = await prisma.movie.findFirst({
      where: {
        titleEn: { equals: titleEn, mode: 'insensitive' },
        ...(year != null ? { year } : {}),
      },
      select: { id: true, slug: true, titleEn: true, year: true },
    });
    if (duplicate) {
      throw new HttpError(
        409,
        `A movie titled "${duplicate.titleEn}"${duplicate.year != null ? ` (${duplicate.year})` : ''} already exists (${duplicate.slug}). Open it to edit instead.`,
      );
    }

    const slug = await uniqueMovieSlug(titleEn);
    const created = await prisma.movie.create({
      data: {
        slug,
        titleEn,
        titleKn: body.titleKn?.trim() || null,
        synopsisEn: body.synopsisEn?.trim() || null,
        year,
        releaseDate,
        status:
          body.status ??
          (releaseDate && releaseDate.getTime() <= Date.now() ? MovieStatus.RELEASED : MovieStatus.READY),
        certification: body.certification?.trim() || null,
        runtimeMinutes: body.runtimeMinutes ?? null,
        language: 'kn',
        industry: 'KANNADA_CINEMA',
        isDemo: false,
        publicationStatus: 'PUBLIC',
        verificationStatus: VerificationStatus.CONFIRMED,
      },
    });

    void emitNotification(prisma, {
      type: 'NEW_MOVIE',
      message: `${created.titleEn} was added to the catalogue.`,
      entityType: 'MOVIE',
      entityId: created.id,
      entitySlug: created.slug,
      entityLabel: created.titleEn,
      imageUrl: created.posterUrl,
      verificationStatus: created.verificationStatus,
    });

    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

/** Bulk-approve every PENDING_REVIEW movie (news-agent catalogue gate). Must be before :idOrSlug. */
adminRouter.post('/movies/publication/approve-all', async (_req, res, next) => {
  try {
    const pending = await prisma.movie.findMany({
      where: { publicationStatus: 'PENDING_REVIEW' },
      select: {
        id: true,
        slug: true,
        titleEn: true,
        posterUrl: true,
        verificationStatus: true,
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    const approved: { id: string; slug: string; publicationStatus: string }[] = [];
    for (const movie of pending) {
      approved.push(await applyPublicationAction(movie, 'approve'));
    }

    res.json({ data: { approved: approved.length, movies: approved } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/movies/:idOrSlug/publication', async (req, res, next) => {
  try {
    const idOrSlug = req.params.idOrSlug;
    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';
    if (action !== 'approve' && action !== 'reject') {
      throw new HttpError(400, 'Invalid action; use approve or reject');
    }

    const movie = await prisma.movie.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: {
        id: true,
        slug: true,
        titleEn: true,
        posterUrl: true,
        publicationStatus: true,
        verificationStatus: true,
      },
    });
    if (!movie) throw new HttpError(404, 'Movie not found');
    if (movie.publicationStatus !== 'PENDING_REVIEW') {
      throw new HttpError(400, 'Movie is not pending review');
    }

    const updated = await applyPublicationAction(movie, action);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/movies/:slug/videos', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, slug: true, titleEn: true },
    });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const videos = await prisma.video.findMany({
      where: { movieId: movie.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: { movie, videos } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/movies/:slug', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({
      where: { slug: req.params.slug },
      include: {
        cast: { include: { person: true }, orderBy: { billing: 'asc' } },
        crew: { include: { person: true } },
        videos: { orderBy: { createdAt: 'desc' } },
        genres: { include: { genre: true } },
        posters: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!movie) throw new HttpError(404, 'Movie not found');

    // Legacy: seed posters table from single posterUrl once
    if (movie.posters.length === 0 && movie.posterUrl) {
      const created = await prisma.moviePoster.create({
        data: {
          movieId: movie.id,
          url: movie.posterUrl,
          label: 'Primary',
          sortOrder: 0,
          isPrimary: true,
        },
      });
      movie.posters = [created];
    }

    res.json({ data: movie });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/movies/:slug', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({ where: { slug: req.params.slug } });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const body = movieUpdateBody.parse(req.body);

    const data: Prisma.MovieUpdateInput = {};
    if (body.titleEn !== undefined) data.titleEn = body.titleEn;
    if (body.titleKn !== undefined) data.titleKn = body.titleKn;
    if (body.synopsisEn !== undefined) data.synopsisEn = body.synopsisEn;
    if (body.synopsisKn !== undefined) data.synopsisKn = body.synopsisKn;
    if (body.posterUrl !== undefined) data.posterUrl = body.posterUrl || null;
    if (body.backdropUrl !== undefined) data.backdropUrl = body.backdropUrl || null;
    if (body.status !== undefined) data.status = body.status;
    if (body.year !== undefined) data.year = body.year;
    if (body.releaseDate !== undefined) {
      data.releaseDate =
        body.releaseDate == null ? null : new Date(`${body.releaseDate}T12:00:00.000Z`);
      // Keep year in sync when admin sets a release date and did not also send year.
      if (body.year === undefined && body.releaseDate) {
        data.year = Number(body.releaseDate.slice(0, 4));
      }
    }
    if (body.certification !== undefined) data.certification = body.certification;
    if (body.runtimeMinutes !== undefined) data.runtimeMinutes = body.runtimeMinutes;
    data.isDemo = false;

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.movie.update({ where: { id: movie.id }, data });
      }

      const promoVideos = [
        { type: VideoType.TRAILER, label: 'Trailer', url: body.trailerUrl, title: body.trailerTitleEn },
        { type: VideoType.TEASER, label: 'Teaser', url: body.teaserUrl, title: undefined },
        {
          type: VideoType.TITLE_ANNOUNCEMENT,
          label: 'Title Announcement',
          url: body.titleAnnouncementUrl,
          title: undefined,
        },
      ];
      for (const promo of promoVideos) {
        if (promo.url === undefined) continue;
        const url = (promo.url || '').trim();
        const where = {
          movieId: movie.id,
          type: promo.type,
          reviewStatus: { not: VideoReviewStatus.REJECTED },
        };
        if (!url) {
          await tx.video.deleteMany({ where });
          continue;
        }
        const ytId = youtubeIdFromUrl(url);
        if (!ytId) throw new HttpError(400, `${promo.label} must be a valid YouTube link`);
        // Same pick as the admin form: newest approved, otherwise newest pending.
        const candidates = await tx.video.findMany({ where, orderBy: { createdAt: 'desc' } });
        const existing =
          candidates.find((v) => v.reviewStatus === VideoReviewStatus.APPROVED) ?? candidates[0];
        const unchanged = existing && youtubeIdFromUrl(existing.url) === ytId;
        const payload = {
          titleEn:
            promo.title?.trim() ||
            (unchanged ? existing.titleEn : `${body.titleEn ?? movie.titleEn} ${promo.label}`),
          url,
          thumbnailUrl: youtubeThumbUrl(ytId),
          type: promo.type,
          reviewStatus: VideoReviewStatus.APPROVED,
        };
        if (existing) {
          await tx.video.update({ where: { id: existing.id }, data: payload });
        } else {
          await tx.video.create({ data: { ...payload, movieId: movie.id } });
        }
      }

      if (body.fullMovieUrl !== undefined) {
        const url = (body.fullMovieUrl || '').trim();
        if (!url) {
          await tx.video.deleteMany({
            where: { movieId: movie.id, type: VideoType.FULL_MOVIE, reviewStatus: VideoReviewStatus.APPROVED },
          });
        } else {
          const ytId = youtubeIdFromUrl(url);
          if (!ytId) throw new HttpError(400, 'fullMovieUrl must be a valid YouTube link');
          const titleEn = body.fullMovieTitleEn?.trim() || `${movie.titleEn} Full Movie`;
          const now = new Date();
          await tx.video.updateMany({
            where: {
              movieId: movie.id,
              type: VideoType.FULL_MOVIE,
              reviewStatus: VideoReviewStatus.APPROVED,
            },
            data: { reviewStatus: VideoReviewStatus.REJECTED, reviewedAt: now },
          });
          const existingPending = await tx.video.findFirst({
            where: { movieId: movie.id, type: VideoType.FULL_MOVIE, url },
          });
          if (existingPending) {
            await tx.video.update({
              where: { id: existingPending.id },
              data: {
                titleEn,
                url,
                thumbnailUrl: youtubeThumbUrl(ytId),
                type: VideoType.FULL_MOVIE,
                reviewStatus: VideoReviewStatus.APPROVED,
                reviewedAt: now,
              },
            });
          } else {
            await tx.video.create({
              data: {
                movieId: movie.id,
                titleEn,
                url,
                thumbnailUrl: youtubeThumbUrl(ytId),
                type: VideoType.FULL_MOVIE,
                reviewStatus: VideoReviewStatus.APPROVED,
                reviewedAt: now,
              },
            });
          }
        }
      }

      if (body.cast) {
        await tx.movieCast.deleteMany({ where: { movieId: movie.id } });
        for (let i = 0; i < body.cast.length; i++) {
          const row = body.cast[i]!;
          const personId = await resolvePersonId(
            { ...row, profession: row.profession ?? PersonProfession.ACTOR },
            tx,
          );
          await tx.movieCast.create({
            data: {
              movieId: movie.id,
              personId,
              character: row.character ?? null,
              billing: row.billing ?? i,
            },
          });
        }
      }

      if (body.crew) {
        await tx.movieCrew.deleteMany({ where: { movieId: movie.id } });
        for (const row of body.crew) {
          const personId = await resolvePersonId({ ...row, profession: row.role }, tx);
          await tx.movieCrew.create({
            data: {
              movieId: movie.id,
              personId,
              role: row.role,
              credit: row.credit ?? null,
            },
          });
        }
      }
    }, { maxWait: 10_000, timeout: 30_000 });

    const updated = await prisma.movie.findUnique({
      where: { id: movie.id },
      include: {
        cast: { include: { person: true }, orderBy: { billing: 'asc' } },
        crew: { include: { person: true } },
        videos: { orderBy: { createdAt: 'desc' } },
        genres: { include: { genre: true } },
        posters: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

async function syncPrimaryPosterUrl(movieId: string) {
  const primary = await prisma.moviePoster.findFirst({
    where: { movieId, isPrimary: true },
    orderBy: { sortOrder: 'asc' },
  });
  const fallback = primary ?? (await prisma.moviePoster.findFirst({
    where: { movieId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  }));
  await prisma.movie.update({
    where: { id: movieId },
    data: { posterUrl: fallback?.url ?? null, isDemo: false },
  });
  return fallback;
}

adminRouter.post('/movies/:slug/posters', (req, res, next) => {
  uploadPoster.array('posters', 20)(req, res, (err) => {
    if (err) {
      next(err instanceof HttpError ? err : new HttpError(400, err.message || 'Upload failed'));
      return;
    }
    void (async () => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      try {
        if (files.length === 0) throw new HttpError(400, 'At least one poster image is required');
        const movie = await prisma.movie.findUnique({
          where: { slug: req.params.slug },
          include: { _count: { select: { posters: true } } },
        });
        if (!movie) throw new HttpError(404, 'Movie not found');

        await persistUploadedFiles('posters', files);

        const existingCount = movie._count.posters;
        const makeFirstPrimary = existingCount === 0 && !movie.posterUrl;

        const created = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i]!;
          const url = `/api/uploads/posters/${file.filename}`;
          const row = await prisma.moviePoster.create({
            data: {
              movieId: movie.id,
              url,
              sortOrder: existingCount + i,
              isPrimary: makeFirstPrimary && i === 0,
              label: files.length === 1 ? 'Poster' : `Poster ${existingCount + i + 1}`,
            },
          });
          created.push(row);
        }

        // If movie had legacy posterUrl but no poster rows, keep it and don't steal primary unless empty
        if (existingCount === 0 && movie.posterUrl && !makeFirstPrimary) {
          await prisma.moviePoster.create({
            data: {
              movieId: movie.id,
              url: movie.posterUrl,
              sortOrder: -1,
              isPrimary: true,
              label: 'Primary',
            },
          });
        }

        await syncPrimaryPosterUrl(movie.id);

        const posters = await prisma.moviePoster.findMany({
          where: { movieId: movie.id },
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        });
        const refreshed = await prisma.movie.findUnique({
          where: { id: movie.id },
          select: { id: true, slug: true, posterUrl: true },
        });
        res.status(201).json({ data: { ...refreshed, posters, uploaded: created } });
      } catch (e) {
        for (const file of files) {
          try {
            fs.unlinkSync(file.path);
          } catch {
            /* ignore */
          }
        }
        next(e);
      }
    })();
  });
});

/** @deprecated Prefer POST /posters (multi). Kept for single-file clients. */
adminRouter.post('/movies/:slug/poster', (req, res, next) => {
  uploadPoster.single('poster')(req, res, (err) => {
    if (err) {
      next(err instanceof HttpError ? err : new HttpError(400, err.message || 'Upload failed'));
      return;
    }
    void (async () => {
      try {
        if (!req.file) throw new HttpError(400, 'Poster image is required');
        const movie = await prisma.movie.findUnique({
          where: { slug: req.params.slug },
          include: { _count: { select: { posters: true } } },
        });
        if (!movie) throw new HttpError(404, 'Movie not found');
        await persistUploadedFiles('posters', [req.file]);
        const url = `/api/uploads/posters/${req.file.filename}`;
        const isPrimary = movie._count.posters === 0;
        await prisma.moviePoster.create({
          data: {
            movieId: movie.id,
            url,
            sortOrder: movie._count.posters,
            isPrimary,
            label: 'Poster',
          },
        });
        await syncPrimaryPosterUrl(movie.id);
        const posters = await prisma.moviePoster.findMany({
          where: { movieId: movie.id },
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        });
        res.status(201).json({
          data: {
            id: movie.id,
            slug: movie.slug,
            posterUrl: posters.find((p) => p.isPrimary)?.url ?? url,
            posters,
          },
        });
      } catch (e) {
        if (req.file?.path) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            /* ignore */
          }
        }
        next(e);
      }
    })();
  });
});

adminRouter.patch('/movies/:slug/posters/:posterId', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({ where: { slug: req.params.slug } });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const poster = await prisma.moviePoster.findFirst({
      where: { id: req.params.posterId, movieId: movie.id },
    });
    if (!poster) throw new HttpError(404, 'Poster not found');

    const setPrimary = req.body?.isPrimary === true || req.body?.isPrimary === 'true';
    if (setPrimary) {
      await prisma.$transaction([
        prisma.moviePoster.updateMany({ where: { movieId: movie.id }, data: { isPrimary: false } }),
        prisma.moviePoster.update({ where: { id: poster.id }, data: { isPrimary: true } }),
        prisma.movie.update({ where: { id: movie.id }, data: { posterUrl: poster.url, isDemo: false } }),
      ]);
    }

    const posters = await prisma.moviePoster.findMany({
      where: { movieId: movie.id },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ data: { posters, posterUrl: posters.find((p) => p.isPrimary)?.url ?? movie.posterUrl } });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/movies/:slug/posters/:posterId', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({ where: { slug: req.params.slug } });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const poster = await prisma.moviePoster.findFirst({
      where: { id: req.params.posterId, movieId: movie.id },
    });
    if (!poster) throw new HttpError(404, 'Poster not found');

    await prisma.moviePoster.delete({ where: { id: poster.id } });
    await deleteRemoteUpload(poster.url);

    if (poster.url.startsWith('/api/uploads/posters/')) {
      const full = path.join(postersUploadDir, path.basename(poster.url));
      if (full.startsWith(postersUploadDir) && fs.existsSync(full)) {
        try {
          fs.unlinkSync(full);
        } catch {
          /* ignore */
        }
      }
    }

    const remaining = await prisma.moviePoster.findMany({ where: { movieId: movie.id } });
    if (poster.isPrimary && remaining[0]) {
      await prisma.moviePoster.update({ where: { id: remaining[0].id }, data: { isPrimary: true } });
    }
    await syncPrimaryPosterUrl(movie.id);

    const posters = await prisma.moviePoster.findMany({
      where: { movieId: movie.id },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ data: { posters, posterUrl: posters.find((p) => p.isPrimary)?.url ?? null } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/trailers', async (req, res, next) => {
  try {
    const body = trailerBody.parse(req.body);
    const ytId = youtubeIdFromUrl(body.url);
    if (!ytId) throw new HttpError(400, 'URL must be a valid YouTube link');

    const movie = await prisma.movie.findUnique({ where: { slug: body.movieSlug } });
    if (!movie) throw new HttpError(404, 'Movie not found');

    const type = body.type ?? VideoType.TRAILER;
    const titleEn =
      body.titleEn?.trim() ||
      `${movie.titleEn}${
        type === VideoType.TEASER
          ? ' Teaser'
          : type === VideoType.TITLE_ANNOUNCEMENT
            ? ' Title Announcement'
            : ' Trailer'
      }`;

    const video = await prisma.video.create({
      data: {
        movieId: movie.id,
        titleEn,
        titleKn: body.titleKn ?? null,
        type,
        url: body.url.includes('http') ? body.url : `https://www.youtube.com/watch?v=${ytId}`,
        thumbnailUrl: youtubeThumbUrl(ytId),
        reviewStatus: VideoReviewStatus.APPROVED,
      },
    });

    res.status(201).json({ data: video });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/movies/:slug/full-movie/:videoId/approve', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({ where: { slug: req.params.slug } });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const video = await prisma.video.findFirst({
      where: { id: req.params.videoId, movieId: movie.id, type: VideoType.FULL_MOVIE },
    });
    if (!video) throw new HttpError(404, 'Full movie video not found');
    const now = new Date();
    await prisma.$transaction([
      prisma.video.updateMany({
        where: {
          movieId: movie.id,
          type: VideoType.FULL_MOVIE,
          reviewStatus: VideoReviewStatus.APPROVED,
          NOT: { id: video.id },
        },
        data: { reviewStatus: VideoReviewStatus.REJECTED, reviewedAt: now },
      }),
      prisma.video.update({
        where: { id: video.id },
        data: { reviewStatus: VideoReviewStatus.APPROVED, reviewedAt: now },
      }),
    ]);
    const videos = await prisma.video.findMany({
      where: { movieId: movie.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: { videos } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/movies/:slug/full-movie/:videoId/reject', async (req, res, next) => {
  try {
    const movie = await prisma.movie.findUnique({ where: { slug: req.params.slug } });
    if (!movie) throw new HttpError(404, 'Movie not found');
    const video = await prisma.video.findFirst({
      where: { id: req.params.videoId, movieId: movie.id, type: VideoType.FULL_MOVIE },
    });
    if (!video) throw new HttpError(404, 'Full movie video not found');
    await prisma.video.update({
      where: { id: video.id },
      data: { reviewStatus: VideoReviewStatus.REJECTED, reviewedAt: new Date() },
    });
    const videos = await prisma.video.findMany({
      where: { movieId: movie.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: { videos } });
  } catch (err) {
    next(err);
  }
});

const TRAILER_TYPES = [VideoType.TRAILER, VideoType.TEASER, VideoType.TITLE_ANNOUNCEMENT];

adminRouter.get('/trailers/pending', async (_req, res, next) => {
  try {
    const where = { type: { in: TRAILER_TYPES }, reviewStatus: VideoReviewStatus.PENDING };
    const [total, data] = await Promise.all([
      prisma.video.count({ where }),
      prisma.video.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          titleEn: true,
          url: true,
          thumbnailUrl: true,
          channelTitle: true,
          reviewNote: true,
          discoveredAt: true,
          movie: {
            select: { slug: true, titleEn: true, year: true, publicationStatus: true },
          },
        },
      }),
    ]);
    res.json({ data, total });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/trailers/approve-all', async (_req, res, next) => {
  try {
    const result = await prisma.video.updateMany({
      where: { type: { in: TRAILER_TYPES }, reviewStatus: VideoReviewStatus.PENDING },
      data: { reviewStatus: VideoReviewStatus.APPROVED, reviewedAt: new Date() },
    });
    res.json({ data: { approved: result.count } });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/trailers/:id/:decision', async (req, res, next) => {
  try {
    const decision = req.params.decision;
    if (decision !== 'approve' && decision !== 'reject') throw new HttpError(404, 'Not found');
    const video = await prisma.video.findFirst({
      where: { id: req.params.id, type: { in: TRAILER_TYPES } },
    });
    if (!video) throw new HttpError(404, 'Trailer not found');
    const updated = await prisma.video.update({
      where: { id: video.id },
      data: {
        reviewStatus:
          decision === 'approve' ? VideoReviewStatus.APPROVED : VideoReviewStatus.REJECTED,
        reviewedAt: new Date(),
      },
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/trailers/:id', async (req, res, next) => {
  try {
    const existing = await prisma.video.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Trailer not found');
    await prisma.video.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/scripts', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const [total, data] = await Promise.all([
      prisma.script.count(),
      prisma.script.findMany({
        skip,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
        include: {
          movie: { select: { slug: true, titleEn: true, titleKn: true } },
        },
      }),
    ]);
    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/scripts', (req, res, next) => {
  upload.single('pdf')(req, res, (err) => {
    if (err) {
      next(err instanceof HttpError ? err : new HttpError(400, err.message || 'Upload failed'));
      return;
    }
    void (async () => {
      try {
        if (!req.file) throw new HttpError(400, 'PDF file is required');

        const titleEn = String(req.body.titleEn ?? '').trim();
        if (!titleEn) throw new HttpError(400, 'titleEn is required');

        const titleKn = req.body.titleKn ? String(req.body.titleKn).trim() : null;
        const summaryEn = req.body.summaryEn ? String(req.body.summaryEn).trim() : null;
        const summaryKn = req.body.summaryKn ? String(req.body.summaryKn).trim() : null;
        const writers = req.body.writers ? String(req.body.writers).trim() : null;
        const movieSlug = req.body.movieSlug ? String(req.body.movieSlug).trim() : '';
        const language = req.body.language ? String(req.body.language).trim() : 'kn';
        const yearRaw = req.body.year ? Number(req.body.year) : null;
        const pageCountRaw = req.body.pageCount ? Number(req.body.pageCount) : null;
        const featured = String(req.body.featured ?? '') === 'true';

        let type: ScriptType = ScriptType.SCREENPLAY;
        if (req.body.type && Object.values(ScriptType).includes(req.body.type as ScriptType)) {
          type = req.body.type as ScriptType;
        }

        let movieId: string | null = null;
        if (movieSlug) {
          const movie = await prisma.movie.findUnique({ where: { slug: movieSlug } });
          if (!movie) throw new HttpError(404, 'Movie not found');
          movieId = movie.id;
        }

        const slugInput = req.body.slug ? String(req.body.slug).trim() : titleEn;
        const slug = await uniqueScriptSlug(slugify(slugInput));
        await persistUploadedFiles('scripts', [req.file]);
        const pdfUrl = `/api/uploads/scripts/${req.file.filename}`;

        const script = await prisma.script.create({
          data: {
            slug,
            titleEn,
            titleKn,
            summaryEn,
            summaryKn,
            pdfUrl,
            type,
            language,
            writers,
            movieId,
            featured,
            isDemo: false,
            year: yearRaw && Number.isFinite(yearRaw) ? yearRaw : null,
            pageCount: pageCountRaw && Number.isFinite(pageCountRaw) ? pageCountRaw : null,
          },
          include: {
            movie: { select: { slug: true, titleEn: true, titleKn: true } },
          },
        });

        res.status(201).json({ data: script });
      } catch (e) {
        if (req.file?.path) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            /* ignore */
          }
        }
        next(e);
      }
    })();
  });
});

adminRouter.delete('/scripts/:id', async (req, res, next) => {
  try {
    const existing = await prisma.script.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Script not found');

    await prisma.script.delete({ where: { id: req.params.id } });
    await deleteRemoteUpload(existing.pdfUrl);

    if (existing.pdfUrl.startsWith('/api/uploads/scripts/')) {
      const filename = path.basename(existing.pdfUrl);
      const full = path.join(scriptsUploadDir, filename);
      if (full.startsWith(scriptsUploadDir) && fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ── People / actor gallery photos ──────────────────────────────────────────

async function ensurePersonPhotoGallery(person: {
  id: string;
  slug: string;
  nameEn: string;
  roles: { profession: PersonProfession }[];
}) {
  const gallerySlug = `person-${person.slug}-photos`;
  const isActress = person.roles.some((r) => r.profession === PersonProfession.ACTRESS);
  const category = isActress ? 'ACTRESSES' : 'ACTORS';
  const existing = await prisma.gallery.findUnique({ where: { slug: gallerySlug } });
  if (existing) return existing;
  return prisma.gallery.create({
    data: {
      slug: gallerySlug,
      titleEn: `${person.nameEn} — Photos`,
      category,
      coverUrl: null,
    },
  });
}

adminRouter.get('/people', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    // Admin gallery needs the full directory — allow large pages
    const pageSize = Math.min(2000, Math.max(1, Number(req.query.pageSize ?? 100) || 100));
    const skip = (page - 1) * pageSize;
    const q = (req.query.q as string | undefined)?.trim();
    const where: Prisma.PersonWhereInput = {};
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

adminRouter.get('/people/:slug', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({
      where: { slug: req.params.slug },
      include: {
        roles: true,
        galleryImages: {
          include: { image: true },
          orderBy: { image: { sortOrder: 'asc' } },
        },
        castCredits: {
          include: {
            movie: {
              select: {
                id: true,
                slug: true,
                titleEn: true,
                titleKn: true,
                year: true,
                posterUrl: true,
                status: true,
              },
            },
          },
          orderBy: [{ movie: { year: 'desc' } }, { billing: 'asc' }],
        },
        crewCredits: {
          include: {
            movie: {
              select: {
                id: true,
                slug: true,
                titleEn: true,
                titleKn: true,
                year: true,
                posterUrl: true,
                status: true,
              },
            },
          },
          orderBy: [{ movie: { year: 'desc' } }],
        },
        _count: { select: { castCredits: true, crewCredits: true, galleryImages: true } },
      },
    });
    if (!person) throw new HttpError(404, 'Person not found');
    res.json({ data: person });
  } catch (err) {
    next(err);
  }
});

const optionalProfileUrl = z.union([z.string().max(500), z.null()]).optional();

const personProfileBody = z.object({
  wikipediaUrl: optionalProfileUrl,
  instagramUrl: optionalProfileUrl,
  twitterUrl: optionalProfileUrl,
  imdbUrl: optionalProfileUrl,
  bioEn: z.union([z.string().max(20000), z.literal(''), z.null()]).optional(),
  bioKn: z.union([z.string().max(20000), z.literal(''), z.null()]).optional(),
  nameKn: z.union([z.string().max(200), z.literal(''), z.null()]).optional(),
});

function normalizeOptionalUrl(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  let trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `https://${trimmed}`;
  try {
    // eslint-disable-next-line no-new
    new URL(trimmed);
  } catch {
    throw new HttpError(400, `Invalid URL: ${value}`);
  }
  return trimmed;
}

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

adminRouter.patch('/people/:slug', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const body = personProfileBody.parse(req.body);

    const data: Prisma.PersonUpdateInput = { isDemo: false };
    const wikipediaUrl = normalizeOptionalUrl(body.wikipediaUrl);
    const instagramUrl = normalizeOptionalUrl(body.instagramUrl);
    const twitterUrl = normalizeOptionalUrl(body.twitterUrl);
    const imdbUrl = normalizeOptionalUrl(body.imdbUrl);
    const bioEn = normalizeOptionalText(body.bioEn);
    const bioKn = normalizeOptionalText(body.bioKn);
    const nameKn = normalizeOptionalText(body.nameKn);

    if (wikipediaUrl !== undefined) data.wikipediaUrl = wikipediaUrl;
    if (instagramUrl !== undefined) data.instagramUrl = instagramUrl;
    if (twitterUrl !== undefined) data.twitterUrl = twitterUrl;
    if (imdbUrl !== undefined) data.imdbUrl = imdbUrl;
    if (bioEn !== undefined) data.bioEn = bioEn;
    if (bioKn !== undefined) data.bioKn = bioKn;
    if (nameKn !== undefined) data.nameKn = nameKn;

    await prisma.person.update({ where: { id: person.id }, data });
    const updated = await loadAdminPerson(person.slug);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

async function loadAdminPerson(slug: string) {
  return prisma.person.findUnique({
    where: { slug },
    include: {
      roles: true,
      galleryImages: {
        include: { image: true },
        orderBy: { image: { sortOrder: 'asc' } },
      },
      castCredits: {
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              titleEn: true,
              titleKn: true,
              year: true,
              posterUrl: true,
              status: true,
            },
          },
        },
        orderBy: [{ movie: { year: 'desc' } }, { billing: 'asc' }],
      },
      crewCredits: {
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              titleEn: true,
              titleKn: true,
              year: true,
              posterUrl: true,
              status: true,
            },
          },
        },
        orderBy: [{ movie: { year: 'desc' } }],
      },
      _count: { select: { castCredits: true, crewCredits: true, galleryImages: true } },
    },
  });
}

const personFilmographyBody = z.object({
  movieId: z.string().uuid().optional(),
  movieSlug: z.string().min(1).optional(),
  character: z.string().max(200).nullable().optional(),
  billing: z.number().int().min(0).max(9999).optional(),
  kind: z.enum(['cast', 'crew']).optional().default('cast'),
  role: z.nativeEnum(PersonProfession).optional(),
  credit: z.string().max(200).nullable().optional(),
});

adminRouter.post('/people/:slug/filmography', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const body = personFilmographyBody.parse(req.body ?? {});

    let movie =
      (body.movieId
        ? await prisma.movie.findUnique({ where: { id: body.movieId } })
        : null) ??
      (body.movieSlug
        ? await prisma.movie.findUnique({ where: { slug: body.movieSlug } })
        : null);
    if (!movie) throw new HttpError(400, 'movieId or movieSlug is required and must exist');

    const kind = body.kind ?? 'cast';
    if (kind === 'crew') {
      const role = body.role ?? PersonProfession.OTHER_TECHNICIAN;
      const existing = await prisma.movieCrew.findFirst({
        where: { personId: person.id, movieId: movie.id, role },
      });
      if (existing) {
        await prisma.movieCrew.update({
          where: { id: existing.id },
          data: { credit: body.credit ?? existing.credit },
        });
      } else {
        await prisma.movieCrew.create({
          data: {
            personId: person.id,
            movieId: movie.id,
            role,
            credit: body.credit ?? null,
          },
        });
      }
    } else {
      const existing = await prisma.movieCast.findFirst({
        where: { personId: person.id, movieId: movie.id },
      });
      if (existing) {
        await prisma.movieCast.update({
          where: { id: existing.id },
          data: {
            character: body.character !== undefined ? body.character : existing.character,
            billing: body.billing ?? existing.billing,
          },
        });
      } else {
        const maxBilling = await prisma.movieCast.aggregate({
          where: { movieId: movie.id },
          _max: { billing: true },
        });
        await prisma.movieCast.create({
          data: {
            personId: person.id,
            movieId: movie.id,
            character: body.character ?? null,
            billing: body.billing ?? (maxBilling._max.billing ?? -1) + 1,
          },
        });
      }
    }

    await prisma.person.update({ where: { id: person.id }, data: { isDemo: false } });
    const refreshed = await loadAdminPerson(person.slug);
    res.status(201).json({ data: refreshed });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/people/:slug/filmography/:creditId', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const body = z
      .object({
        kind: z.enum(['cast', 'crew']).optional().default('cast'),
        character: z.string().max(200).nullable().optional(),
        billing: z.number().int().min(0).max(9999).optional(),
        credit: z.string().max(200).nullable().optional(),
        role: z.nativeEnum(PersonProfession).optional(),
      })
      .parse(req.body ?? {});

    if (body.kind === 'crew') {
      const row = await prisma.movieCrew.findFirst({
        where: { id: req.params.creditId, personId: person.id },
      });
      if (!row) throw new HttpError(404, 'Crew credit not found');
      await prisma.movieCrew.update({
        where: { id: row.id },
        data: {
          ...(body.credit !== undefined ? { credit: body.credit } : {}),
          ...(body.role !== undefined ? { role: body.role } : {}),
        },
      });
    } else {
      const row = await prisma.movieCast.findFirst({
        where: { id: req.params.creditId, personId: person.id },
      });
      if (!row) throw new HttpError(404, 'Cast credit not found');
      await prisma.movieCast.update({
        where: { id: row.id },
        data: {
          ...(body.character !== undefined ? { character: body.character } : {}),
          ...(body.billing !== undefined ? { billing: body.billing } : {}),
        },
      });
    }

    const refreshed = await loadAdminPerson(person.slug);
    res.json({ data: refreshed });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/people/:slug/filmography/:creditId', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const kind = (req.query.kind as string) === 'crew' ? 'crew' : 'cast';

    if (kind === 'crew') {
      const row = await prisma.movieCrew.findFirst({
        where: { id: req.params.creditId, personId: person.id },
      });
      if (!row) throw new HttpError(404, 'Crew credit not found');
      await prisma.movieCrew.delete({ where: { id: row.id } });
    } else {
      const row = await prisma.movieCast.findFirst({
        where: { id: req.params.creditId, personId: person.id },
      });
      if (!row) throw new HttpError(404, 'Cast credit not found');
      await prisma.movieCast.delete({ where: { id: row.id } });
    }

    const refreshed = await loadAdminPerson(person.slug);
    res.json({ data: refreshed });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/people/:slug/photos', (req, res, next) => {
  uploadPeoplePhoto.array('photos', 30)(req, res, (err) => {
    if (err) {
      next(err instanceof HttpError ? err : new HttpError(400, err.message || 'Upload failed'));
      return;
    }
    void (async () => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      try {
        if (files.length === 0) throw new HttpError(400, 'At least one photo is required');
        const person = await prisma.person.findUnique({
          where: { slug: req.params.slug },
          include: {
            roles: true,
            _count: { select: { galleryImages: true } },
          },
        });
        if (!person) throw new HttpError(404, 'Person not found');

        await persistUploadedFiles('people', files);
        const gallery = await ensurePersonPhotoGallery(person);
        const isActress = person.roles.some((r) => r.profession === PersonProfession.ACTRESS);
        const category = isActress ? 'ACTRESSES' : 'ACTORS';
        const setPortrait =
          req.body?.setPortrait === '1' ||
          req.body?.setPortrait === 'true' ||
          (person._count.galleryImages === 0 && !person.portraitUrl);

        const created = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i]!;
          const url = `/api/uploads/people/${file.filename}`;
          const image = await prisma.galleryImage.create({
            data: {
              galleryId: gallery.id,
              src: url,
              thumbUrl: url,
              altEn: person.nameEn,
              captionEn: files.length === 1 ? person.nameEn : `${person.nameEn} (${person._count.galleryImages + i + 1})`,
              category,
              sortOrder: person._count.galleryImages + i,
              people: { create: { personId: person.id } },
            },
          });
          created.push(image);
        }

        if (setPortrait && created[0]) {
          await prisma.person.update({
            where: { id: person.id },
            data: {
              portraitUrl: created[0].src,
              portraitSource: 'admin_upload',
              portraitAt: new Date(),
              isDemo: false,
            },
          });
          if (!gallery.coverUrl) {
            await prisma.gallery.update({
              where: { id: gallery.id },
              data: { coverUrl: created[0].src },
            });
          }
        }

        const refreshed = await loadAdminPerson(person.slug);
        res.status(201).json({ data: refreshed, uploaded: created });
      } catch (e) {
        for (const file of files) {
          try {
            fs.unlinkSync(file.path);
          } catch {
            /* ignore */
          }
        }
        next(e);
      }
    })();
  });
});

adminRouter.post('/people/:slug/photos/:imageId/portrait', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const link = await prisma.galleryImagePerson.findFirst({
      where: { personId: person.id, imageId: req.params.imageId },
      include: { image: true },
    });
    if (!link) throw new HttpError(404, 'Photo not found for this person');
    const updated = await prisma.person.update({
      where: { id: person.id },
      data: {
        portraitUrl: link.image.src,
        portraitSource: 'admin_upload',
        portraitAt: new Date(),
        isDemo: false,
      },
    });
    void updated;
    const gallerySlug = `person-${person.slug}-photos`;
    await prisma.gallery.updateMany({
      where: { slug: gallerySlug },
      data: { coverUrl: link.image.src },
    });
    const refreshed = await loadAdminPerson(person.slug);
    res.json({ data: refreshed });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/people/:slug/photos/:imageId', async (req, res, next) => {
  try {
    const person = await prisma.person.findUnique({ where: { slug: req.params.slug } });
    if (!person) throw new HttpError(404, 'Person not found');
    const link = await prisma.galleryImagePerson.findFirst({
      where: { personId: person.id, imageId: req.params.imageId },
      include: { image: true },
    });
    if (!link) throw new HttpError(404, 'Photo not found for this person');

    const src = link.image.src;
    await prisma.galleryImage.delete({ where: { id: link.imageId } });
    await deleteRemoteUpload(src);

    if (src.startsWith('/api/uploads/people/')) {
      const full = path.join(peoplePhotosUploadDir, path.basename(src));
      if (full.startsWith(peoplePhotosUploadDir) && fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    }

    if (person.portraitUrl === src) {
      const nextPhoto = await prisma.galleryImagePerson.findFirst({
        where: { personId: person.id },
        include: { image: true },
        orderBy: { image: { sortOrder: 'asc' } },
      });
      await prisma.person.update({
        where: { id: person.id },
        data: {
          portraitUrl: nextPhoto?.image.src ?? null,
          portraitSource: nextPhoto ? 'admin_upload' : null,
          portraitAt: nextPhoto ? new Date() : null,
        },
      });
    }

    const refreshed = await loadAdminPerson(person.slug);
    res.json({ data: refreshed });
  } catch (err) {
    next(err);
  }
});

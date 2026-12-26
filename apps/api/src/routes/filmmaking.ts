import { Router } from 'express';
import type { LearningLanguage, Prisma, VideoContentType } from '@prisma/client';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';

export const filmmakingRouter = Router();

const LEARNING_LANGUAGES = new Set([
  'ENGLISH',
  'KANNADA',
  'HINDI',
  'TELUGU',
  'TAMIL',
  'MALAYALAM',
  'OTHER',
]);

const CONTENT_TYPES = new Set([
  'TUTORIAL',
  'MASTERCLASS',
  'WORKSHOP',
  'LECTURE',
  'COURSE',
  'BREAKDOWN',
  'SCENE_ANALYSIS',
  'CASE_STUDY',
  'INTERVIEW',
  'DOCUMENTARY',
  'OTHER',
]);

const videoCardInclude = {
  departments: {
    include: {
      department: { select: { slug: true, nameEn: true } },
    },
  },
  topics: {
    include: {
      topic: { select: { slug: true, nameEn: true } },
    },
  },
} as const;

function mapVideoCard(v: {
  id: string;
  slug: string;
  title: string;
  thumbnailUrl: string | null;
  channelName: string | null;
  language: LearningLanguage;
  contentType: VideoContentType;
  departments: { department: { slug: string; nameEn: string } }[];
  topics: { topic: { slug: string; nameEn: string } }[];
}) {
  return {
    id: v.id,
    slug: v.slug,
    title: v.title,
    thumbnailUrl: v.thumbnailUrl,
    channelName: v.channelName,
    language: v.language,
    contentType: v.contentType,
    departments: v.departments.map((d) => d.department),
    topics: v.topics.map((t) => t.topic),
  };
}

function parseListQuery(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit ?? 20) || 20));
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const language = typeof query.language === 'string' ? query.language.trim() : '';
  const topic = typeof query.topic === 'string' ? query.topic.trim() : '';
  const contentType = typeof query.contentType === 'string' ? query.contentType.trim() : '';
  const sortRaw = typeof query.sort === 'string' ? query.sort.trim() : 'recommended';
  const sort = normalizePublicSort(sortRaw);
  const department = typeof query.department === 'string' ? query.department.trim() : '';
  return { page, limit, search, language, topic, contentType, sort, department };
}

/** Public sorts: recommended | newest. Aliases: relevance→recommended, latest→newest, quality→recommended. */
function normalizePublicSort(sort: string): 'recommended' | 'newest' {
  const s = sort.toLowerCase();
  if (s === 'newest' || s === 'latest') return 'newest';
  // recommended, relevance, quality, or unknown → recommended (quality maps without exposing scores on cards)
  return 'recommended';
}

async function approvedCountForDepartment(
  departmentId: string,
  language?: LearningLanguage,
): Promise<number> {
  return prisma.filmmakingVideo.count({
    where: {
      status: 'APPROVED',
      departments: { some: { departmentId } },
      ...(language ? { language } : {}),
    },
  });
}

function languageQuery(value: unknown): LearningLanguage | undefined {
  const lang = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return LEARNING_LANGUAGES.has(lang) ? (lang as LearningLanguage) : undefined;
}

function buildApprovedWhere(opts: {
  search?: string;
  language?: string;
  topic?: string;
  contentType?: string;
  departmentSlug?: string;
}): Prisma.FilmmakingVideoWhereInput {
  const where: Prisma.FilmmakingVideoWhereInput = {
    status: 'APPROVED',
  };

  if (opts.departmentSlug) {
    where.departments = {
      some: { department: { slug: opts.departmentSlug, isActive: true } },
    };
  }
  if (opts.topic) {
    where.topics = {
      some: { topic: { slug: opts.topic, isActive: true } },
    };
  }
  if (opts.language && LEARNING_LANGUAGES.has(opts.language)) {
    where.language = opts.language as LearningLanguage;
  }
  if (opts.contentType && CONTENT_TYPES.has(opts.contentType)) {
    where.contentType = opts.contentType as VideoContentType;
  }
  if (opts.search) {
    where.OR = [
      { title: { contains: opts.search, mode: 'insensitive' } },
      { description: { contains: opts.search, mode: 'insensitive' } },
      { channelName: { contains: opts.search, mode: 'insensitive' } },
    ];
  }
  return where;
}

function orderByForSort(
  sort: 'recommended' | 'newest',
): Prisma.FilmmakingVideoOrderByWithRelationInput[] {
  if (sort === 'newest') {
    return [{ publishedAt: 'desc' }, { createdAt: 'desc' }];
  }
  // recommended: the admin's order within the department
  return [{ sortOrder: 'asc' }, { createdAt: 'asc' }];
}

filmmakingRouter.get('/departments', async (req, res, next) => {
  try {
    const language = languageQuery(req.query.language);
    const rows = await prisma.filmmakingDepartment.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      select: {
        id: true,
        code: true,
        slug: true,
        nameEn: true,
        nameKn: true,
        descriptionEn: true,
        descriptionKn: true,
        icon: true,
        displayOrder: true,
      },
    });
    const withCounts = await Promise.all(
      rows.map(async (d) => ({
        ...d,
        approvedCount: await approvedCountForDepartment(d.id, language),
      })),
    );
    res.json({ data: withCounts.filter((d) => d.approvedCount > 0) });
  } catch (err) {
    next(err);
  }
});

filmmakingRouter.get('/departments/:slug', async (req, res, next) => {
  try {
    const dept = await prisma.filmmakingDepartment.findFirst({
      where: { slug: req.params.slug, isActive: true },
      select: {
        id: true,
        code: true,
        slug: true,
        nameEn: true,
        nameKn: true,
        descriptionEn: true,
        descriptionKn: true,
        icon: true,
        displayOrder: true,
        topics: {
          where: { isActive: true },
          orderBy: { displayOrder: 'asc' },
          select: {
            id: true,
            slug: true,
            nameEn: true,
            nameKn: true,
            displayOrder: true,
          },
        },
      },
    });
    if (!dept) throw new HttpError(404, 'Department not found');
    const approvedCount = await approvedCountForDepartment(dept.id, languageQuery(req.query.language));
    res.json({ data: { ...dept, approvedCount } });
  } catch (err) {
    next(err);
  }
});

async function listApprovedVideos(
  reqQuery: Record<string, unknown>,
  departmentSlug?: string,
) {
  const q = parseListQuery(reqQuery);
  const where = buildApprovedWhere({
    search: q.search,
    language: q.language,
    topic: q.topic,
    contentType: q.contentType,
    departmentSlug: departmentSlug ?? (q.department || undefined),
  });
  const skip = (q.page - 1) * q.limit;
  const [total, rows] = await Promise.all([
    prisma.filmmakingVideo.count({ where }),
    prisma.filmmakingVideo.findMany({
      where,
      include: videoCardInclude,
      orderBy: orderByForSort(q.sort),
      skip,
      take: q.limit,
    }),
  ]);
  return {
    items: rows.map(mapVideoCard),
    page: q.page,
    limit: q.limit,
    total,
  };
}

filmmakingRouter.get('/departments/:slug/videos', async (req, res, next) => {
  try {
    const dept = await prisma.filmmakingDepartment.findFirst({
      where: { slug: req.params.slug, isActive: true },
      select: { id: true },
    });
    if (!dept) throw new HttpError(404, 'Department not found');
    const data = await listApprovedVideos(req.query as Record<string, unknown>, req.params.slug);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

filmmakingRouter.get('/videos', async (req, res, next) => {
  try {
    const data = await listApprovedVideos(req.query as Record<string, unknown>);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

filmmakingRouter.get('/videos/:slug', async (req, res, next) => {
  try {
    const video = await prisma.filmmakingVideo.findFirst({
      where: { slug: req.params.slug, status: 'APPROVED' },
      include: {
        departments: {
          include: {
            department: {
              select: {
                id: true,
                slug: true,
                nameEn: true,
                nameKn: true,
                code: true,
              },
            },
          },
        },
        topics: {
          include: {
            topic: {
              select: { id: true, slug: true, nameEn: true, nameKn: true },
            },
          },
        },
      },
    });
    if (!video) throw new HttpError(404, 'Video not found');

    res.json({
      data: {
        id: video.id,
        slug: video.slug,
        title: video.title,
        titleEn: video.titleEn,
        titleKn: video.titleKn,
        description: video.description,
        descriptionEn: video.descriptionEn,
        descriptionKn: video.descriptionKn,
        platform: video.platform,
        embedUrl: video.embedUrl,
        videoUrl: video.videoUrl,
        thumbnailUrl: video.thumbnailUrl,
        channelName: video.channelName,
        channelUrl: video.channelUrl,
        language: video.language,
        contentType: video.contentType,
        durationSeconds: video.durationSeconds,
        publishedAt: video.publishedAt,
        departments: video.departments.map((d) => d.department),
        topics: video.topics.map((t) => t.topic),
      },
    });
  } catch (err) {
    next(err);
  }
});

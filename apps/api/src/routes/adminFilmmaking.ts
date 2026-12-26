import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import type { Prisma } from '@prisma/client';
import {
  slugify,
  fetchFilmmakingYoutubeVideos,
  youtubeThumbUrl,
  isFilmmakingYoutubeVideosListEnabled,
} from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  isAllowlistedEmbedUrl,
  parseFilmmakingUrl,
  type ParsedFilmmakingUrl,
} from '../lib/filmmakingUrl.js';
import { uploadsRoot } from './admin.js';
import {
  deleteRemoteUpload,
  persistUploadedFiles,
  uploadKeyFromUrl,
} from '../lib/uploadStorage.js';

export const adminFilmmakingRouter = Router();

const FILMMAKING_UPLOAD_FOLDER = 'filmmaking';
const filmmakingUploadDir = path.join(uploadsRoot, FILMMAKING_UPLOAD_FOLDER);
fs.mkdirSync(filmmakingUploadDir, { recursive: true });

const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/** Supabase free plan caps a single object at 50 MB. */
const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024;

const tutorialUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, filmmakingUploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: MAX_VIDEO_UPLOAD_BYTES, files: 2 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'video') {
      if (!VIDEO_EXTENSIONS.has(ext) || !file.mimetype.startsWith('video/')) {
        cb(new HttpError(400, 'Video must be an MP4, WebM or MOV file'));
        return;
      }
    } else if (file.fieldname === 'thumbnail') {
      if (!IMAGE_EXTENSIONS.has(ext) || !file.mimetype.startsWith('image/')) {
        cb(new HttpError(400, 'Thumbnail must be a JPG, PNG or WebP image'));
        return;
      }
    } else {
      cb(new HttpError(400, `Unexpected file field "${file.fieldname}"`));
      return;
    }
    cb(null, true);
  },
}).fields([
  { name: 'video', maxCount: 1 },
  { name: 'thumbnail', maxCount: 1 },
]);

function uploadPublicPath(filename: string): string {
  return `/api/uploads/${FILMMAKING_UPLOAD_FOLDER}/${filename}`;
}

async function removeStoredUpload(url: string | null | undefined): Promise<void> {
  if (!url) return;
  const key = uploadKeyFromUrl(url);
  if (!key || !key.startsWith(`${FILMMAKING_UPLOAD_FOLDER}/`)) return;
  await fs.promises.unlink(path.join(uploadsRoot, key)).catch(() => undefined);
  await deleteRemoteUpload(url);
}

function optionalText(value: unknown, max = 300): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

type OEmbedInfo = {
  title: string | null;
  channelName: string | null;
  channelUrl: string | null;
  thumbnailUrl: string | null;
};

/** Keyless title/channel lookup for a public YouTube or Vimeo link. */
async function fetchOEmbed(parsed: ParsedFilmmakingUrl): Promise<OEmbedInfo | null> {
  const endpoint =
    parsed.platform === 'YOUTUBE'
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(parsed.videoUrl)}`
      : `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(parsed.videoUrl)}`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      title?: string;
      author_name?: string;
      author_url?: string;
      thumbnail_url?: string;
    };
    return {
      title: body.title?.trim() || null,
      channelName: body.author_name?.trim() || null,
      channelUrl: body.author_url?.trim() || null,
      thumbnailUrl: body.thumbnail_url?.trim() || null,
    };
  } catch {
    return null;
  }
}

async function findDepartmentOrThrow(departmentId: unknown) {
  const id = typeof departmentId === 'string' ? departmentId.trim() : '';
  if (!id) throw new HttpError(400, 'departmentId is required');
  const dept = await prisma.filmmakingDepartment.findUnique({ where: { id } });
  if (!dept) throw new HttpError(400, 'Department not found');
  return dept;
}

async function nextSortOrder(departmentId: string): Promise<number> {
  const agg = await prisma.filmmakingVideo.aggregate({
    where: { departments: { some: { departmentId } } },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

function publishFlag(value: unknown): boolean {
  return value === true || value === 'true' || value === '1' || value === 'on';
}

const VIDEO_STATUSES = new Set([
  'DISCOVERED',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'UNAVAILABLE',
  'ARCHIVED',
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

const LEARNING_LANGUAGES = new Set([
  'ENGLISH',
  'KANNADA',
  'HINDI',
  'TELUGU',
  'TAMIL',
  'MALAYALAM',
  'OTHER',
]);

type LearningLanguage = 'ENGLISH' | 'KANNADA' | 'HINDI' | 'TELUGU' | 'TAMIL' | 'MALAYALAM' | 'OTHER';

function languageFrom(value: unknown): LearningLanguage {
  const lang = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!lang) return 'ENGLISH';
  if (!LEARNING_LANGUAGES.has(lang)) throw new HttpError(400, 'Unsupported video language');
  return lang as LearningLanguage;
}

const SOURCE_TYPES = new Set([
  'OFFICIAL_INDUSTRY',
  'FILM_SCHOOL',
  'OFFICIAL_SOFTWARE_TRAINING',
  'EDUCATIONAL_PLATFORM',
  'ESTABLISHED_FILMMAKING_EDUCATOR',
  'PROFESSIONAL_CREATOR',
  'OPEN_EDUCATIONAL_RESOURCE',
  'GENERAL_SOURCE',
]);

type FilmmakingVideoStatus =
  | 'DISCOVERED'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'UNAVAILABLE'
  | 'ARCHIVED';

const videoInclude = {
  departments: {
    include: {
      department: {
        select: { id: true, code: true, slug: true, nameEn: true, nameKn: true, isActive: true },
      },
    },
  },
  topics: {
    include: {
      topic: { select: { id: true, slug: true, nameEn: true, nameKn: true, departmentId: true } },
    },
  },
  source: true,
  evidence: { orderBy: { retrievedAt: 'desc' as const } },
};

function mapAdminVideo<T extends {
  qualityScore: Prisma.Decimal | number | null;
  relevanceScore: Prisma.Decimal | number | null;
  languageConfidence: Prisma.Decimal | number | null;
  departments: { department: unknown; confidenceScore?: Prisma.Decimal | number | null }[];
  topics: { topic: unknown; confidenceScore?: Prisma.Decimal | number | null }[];
}>(v: T) {
  return {
    ...v,
    qualityScore: v.qualityScore != null ? Number(v.qualityScore) : null,
    relevanceScore: v.relevanceScore != null ? Number(v.relevanceScore) : null,
    languageConfidence: v.languageConfidence != null ? Number(v.languageConfidence) : null,
    departments: v.departments.map((d) => d.department),
    topics: v.topics.map((t) => t.topic),
  };
}

async function uniqueVideoSlug(base: string): Promise<string> {
  let slug = slugify(base) || `filmmaking-${Date.now()}`;
  slug = slug.slice(0, 80);
  let n = 0;
  while (await prisma.filmmakingVideo.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base).slice(0, 70)}-${n}`;
  }
  return slug;
}


// ── Add tutorials ──────────────────────────────────────────────────────────

/** Title / channel / thumbnail for a YouTube or Vimeo link, to prefill the add form. */
adminFilmmakingRouter.get('/link-preview', async (req, res, next) => {
  try {
    const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = parseFilmmakingUrl(url);
    if (!parsed) throw new HttpError(400, 'Paste a YouTube or Vimeo video link');

    const [info, existing] = await Promise.all([
      fetchOEmbed(parsed),
      prisma.filmmakingVideo.findUnique({
        where: {
          platform_externalVideoId: {
            platform: parsed.platform,
            externalVideoId: parsed.externalVideoId,
          },
        },
        select: { id: true, title: true, status: true },
      }),
    ]);

    res.json({
      data: {
        platform: parsed.platform,
        externalVideoId: parsed.externalVideoId,
        videoUrl: parsed.videoUrl,
        embedUrl: parsed.embedUrl,
        title: info?.title ?? null,
        channelName: info?.channelName ?? null,
        channelUrl: info?.channelUrl ?? null,
        thumbnailUrl:
          parsed.platform === 'YOUTUBE'
            ? youtubeThumbUrl(parsed.externalVideoId)
            : (info?.thumbnailUrl ?? null),
        available: info != null,
        existing,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/videos/submit', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const url = String(body.url ?? '').trim();
    if (!url) throw new HttpError(400, 'url is required');

    const parsed = parseFilmmakingUrl(url);
    if (!parsed) throw new HttpError(400, 'Paste a YouTube or Vimeo video link');

    const existing = await prisma.filmmakingVideo.findUnique({
      where: {
        platform_externalVideoId: {
          platform: parsed.platform,
          externalVideoId: parsed.externalVideoId,
        },
      },
      select: { title: true },
    });
    if (existing) throw new HttpError(409, `This video is already in the library as "${existing.title}"`);

    const dept = await findDepartmentOrThrow(body.departmentId);

    let title = optionalText(body.title, 200);
    let channelName = optionalText(body.channelName, 120);
    let channelUrl = optionalText(body.channelUrl, 300);
    let description: string | null = optionalText(body.description, 5000);
    let thumbnailUrl: string | null =
      parsed.platform === 'YOUTUBE' ? youtubeThumbUrl(parsed.externalVideoId) : null;
    let channelId: string | null = null;
    let durationSeconds: number | null = null;
    let publishedAt: Date | null = null;
    let metaSource = 'admin';

    if (parsed.platform === 'YOUTUBE' && isFilmmakingYoutubeVideosListEnabled()) {
      const [meta] = await fetchFilmmakingYoutubeVideos([parsed.externalVideoId]);
      if (meta?.available) {
        metaSource = 'youtube_videos_list';
        title ??= meta.title?.trim() || null;
        channelName ??= meta.channelTitle ?? null;
        description ??= meta.description || null;
        thumbnailUrl = meta.thumbnailUrl ?? thumbnailUrl;
        channelId = meta.channelId ?? null;
        if (!channelUrl && meta.channelId) {
          channelUrl = `https://www.youtube.com/channel/${meta.channelId}`;
        }
        durationSeconds = meta.durationSeconds ?? null;
        publishedAt = meta.publishedAt ? new Date(meta.publishedAt) : null;
      }
    }

    if (!title || !channelName || (!thumbnailUrl && parsed.platform === 'VIMEO')) {
      const info = await fetchOEmbed(parsed);
      if (info) {
        if (metaSource === 'admin') metaSource = 'oembed';
        title ??= info.title;
        channelName ??= info.channelName;
        channelUrl ??= info.channelUrl;
        thumbnailUrl ??= info.thumbnailUrl;
      }
    }

    if (!title) throw new HttpError(400, 'Enter a title for this tutorial');

    const publish = publishFlag(body.publish);
    const now = new Date();
    const video = await prisma.filmmakingVideo.create({
      data: {
        title,
        titleEn: title,
        slug: await uniqueVideoSlug(title),
        description,
        descriptionEn: description,
        platform: parsed.platform,
        externalVideoId: parsed.externalVideoId,
        videoUrl: parsed.videoUrl,
        embedUrl: parsed.embedUrl,
        thumbnailUrl,
        channelName,
        channelId,
        channelUrl,
        durationSeconds,
        publishedAt,
        language: languageFrom(body.language),
        contentType: 'TUTORIAL',
        isEducational: true,
        status: publish ? 'APPROVED' : 'PENDING_REVIEW',
        sortOrder: await nextSortOrder(dept.id),
        sourceUrl: parsed.videoUrl,
        discoveredAt: now,
        lastCheckedAt: now,
        classificationReason: `Added by admin (${metaSource})`,
        reviewedBy: 'admin',
        reviewedAt: publish ? now : null,
        departments: { create: [{ departmentId: dept.id, confidenceScore: 1 }] },
      },
      include: videoInclude,
    });

    res.status(201).json({ data: mapAdminVideo(video) });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post(
  '/videos/upload',
  (req, res, next) => {
    tutorialUpload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        next(
          err.code === 'LIMIT_FILE_SIZE'
            ? new HttpError(413, 'Video is larger than 50 MB. Upload it to YouTube and add the link instead.')
            : new HttpError(400, err.message),
        );
        return;
      }
      next(err);
    });
  },
  async (req, res, next) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const videoFile = files.video?.[0];
    const thumbFile = files.thumbnail?.[0];
    const cleanup = async () => {
      for (const f of [videoFile, thumbFile]) {
        if (f) await fs.promises.unlink(f.path).catch(() => undefined);
      }
    };
    try {
      if (!videoFile) throw new HttpError(400, 'Choose a video file to upload');
      const body = req.body ?? {};
      const dept = await findDepartmentOrThrow(body.departmentId);
      const title = optionalText(body.title, 200);
      if (!title) throw new HttpError(400, 'Enter a title for this tutorial');

      const uploaded = [videoFile, ...(thumbFile ? [thumbFile] : [])];
      await persistUploadedFiles(FILMMAKING_UPLOAD_FOLDER, uploaded);

      const publish = publishFlag(body.publish);
      const now = new Date();
      const videoUrl = uploadPublicPath(videoFile.filename);
      const description = optionalText(body.description, 5000);
      const video = await prisma.filmmakingVideo.create({
        data: {
          title,
          titleEn: title,
          slug: await uniqueVideoSlug(title),
          description,
          descriptionEn: description,
          platform: 'UPLOAD',
          externalVideoId: videoFile.filename,
          videoUrl,
          embedUrl: null,
          thumbnailUrl: thumbFile ? uploadPublicPath(thumbFile.filename) : null,
          channelName: optionalText(body.channelName, 120),
          channelUrl: optionalText(body.channelUrl, 300),
          language: languageFrom(body.language),
          contentType: 'TUTORIAL',
          isEducational: true,
          status: publish ? 'APPROVED' : 'PENDING_REVIEW',
          sortOrder: await nextSortOrder(dept.id),
          sourceUrl: videoUrl,
          discoveredAt: now,
          lastCheckedAt: now,
          classificationReason: 'Uploaded by admin',
          reviewedBy: 'admin',
          reviewedAt: publish ? now : null,
          departments: { create: [{ departmentId: dept.id, confidenceScore: 1 }] },
        },
        include: videoInclude,
      });

      res.status(201).json({ data: mapAdminVideo(video) });
    } catch (err) {
      await cleanup();
      next(err);
    }
  },
);

// ── Videos library ─────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/videos', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 30) || 30));
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const departmentId =
      typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const search =
      (typeof req.query.search === 'string' ? req.query.search.trim() : '') ||
      (typeof req.query.q === 'string' ? req.query.q.trim() : '');

    const where: Prisma.FilmmakingVideoWhereInput = {};
    if (status && status !== 'ALL' && VIDEO_STATUSES.has(status)) {
      where.status = status as FilmmakingVideoStatus;
    }
    if (departmentId === 'none') {
      where.departments = { none: {} };
    } else if (departmentId) {
      where.departments = { some: { departmentId } };
    } else if (department) {
      where.departments = {
        some: {
          OR: [
            { department: { slug: department } },
            { department: { code: department } },
          ],
        },
      };
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { channelName: { contains: search, mode: 'insensitive' } },
        { externalVideoId: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.FilmmakingVideoOrderByWithRelationInput[] =
      departmentId || department
        ? [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        : [{ createdAt: 'desc' }];

    const [total, rows] = await Promise.all([
      prisma.filmmakingVideo.count({ where }),
      prisma.filmmakingVideo.findMany({
        where,
        include: videoInclude,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      data: {
        items: rows.map(mapAdminVideo),
        page,
        limit,
        total,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** Persist the admin's order for one department: `videoIds` top to bottom. */
adminFilmmakingRouter.post('/videos/reorder', async (req, res, next) => {
  try {
    const dept = await findDepartmentOrThrow(req.body?.departmentId);
    const ids: string[] = Array.isArray(req.body?.videoIds) ? req.body.videoIds.map(String) : [];
    if (!ids.length) throw new HttpError(400, 'videoIds is required');
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'videoIds contains duplicates');

    const inDept = await prisma.filmmakingVideo.count({
      where: { id: { in: ids }, departments: { some: { departmentId: dept.id } } },
    });
    if (inDept !== ids.length) {
      throw new HttpError(400, 'Every video must belong to the selected department');
    }

    await prisma.$transaction(
      ids.map((id, index) =>
        prisma.filmmakingVideo.update({ where: { id }, data: { sortOrder: index + 1 } }),
      ),
    );
    res.json({ data: { departmentId: dept.id, count: ids.length } });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.get('/videos/:id', async (req, res, next) => {
  try {
    const video = await prisma.filmmakingVideo.findUnique({
      where: { id: req.params.id },
      include: videoInclude,
    });
    if (!video) throw new HttpError(404, 'Video not found');
    res.json({ data: mapAdminVideo(video) });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/videos/:id', async (req, res, next) => {
  try {
    const existing = await prisma.filmmakingVideo.findUnique({
      where: { id: req.params.id },
      include: { departments: { select: { departmentId: true } } },
    });
    if (!existing) throw new HttpError(404, 'Video not found');

    const body = req.body ?? {};
    if (body.embedUrl != null && !isAllowlistedEmbedUrl(String(body.embedUrl))) {
      throw new HttpError(400, 'embedUrl must be an allowlisted YouTube/Vimeo embed');
    }

    const data: Prisma.FilmmakingVideoUpdateInput = {};

    if (body.departmentId !== undefined) {
      const dept = await findDepartmentOrThrow(body.departmentId);
      const current = existing.departments.map((d) => d.departmentId);
      if (current.length !== 1 || current[0] !== dept.id) {
        data.sortOrder = await nextSortOrder(dept.id);
        await prisma.$transaction([
          prisma.filmmakingVideoDepartment.deleteMany({ where: { videoId: existing.id } }),
          prisma.filmmakingVideoDepartment.create({
            data: { videoId: existing.id, departmentId: dept.id, confidenceScore: 1 },
          }),
        ]);
      }
    }

    if (body.title !== undefined) {
      const title = optionalText(body.title, 200);
      if (!title) throw new HttpError(400, 'Title cannot be empty');
      data.title = title;
      data.titleEn = title;
    }
    if (body.titleKn !== undefined) data.titleKn = optionalText(body.titleKn, 200);
    if (body.description !== undefined) {
      const description = optionalText(body.description, 5000);
      data.description = description;
      data.descriptionEn = description;
    }
    if (body.descriptionKn !== undefined) data.descriptionKn = optionalText(body.descriptionKn, 5000);
    if (body.learningNotes !== undefined) data.learningNotes = optionalText(body.learningNotes, 5000);
    if (body.channelName !== undefined) data.channelName = optionalText(body.channelName, 120);
    if (body.channelUrl !== undefined) data.channelUrl = optionalText(body.channelUrl, 300);
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = optionalText(body.thumbnailUrl, 500);
    if (body.contentType != null && CONTENT_TYPES.has(body.contentType)) {
      data.contentType = body.contentType;
    }
    if (body.language != null) data.language = languageFrom(body.language);
    if (body.embedUrl != null) data.embedUrl = String(body.embedUrl);

    const video = await prisma.filmmakingVideo.update({
      where: { id: existing.id },
      data,
      include: videoInclude,
    });
    res.json({ data: mapAdminVideo(video) });
  } catch (err) {
    next(err);
  }
});

/** Permanently remove a tutorial (and its uploaded file, if any). */
adminFilmmakingRouter.delete('/videos/:id', async (req, res, next) => {
  try {
    const existing = await prisma.filmmakingVideo.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Video not found');
    await prisma.filmmakingVideo.delete({ where: { id: existing.id } });
    if (existing.platform === 'UPLOAD') {
      await removeStoredUpload(existing.videoUrl);
      await removeStoredUpload(existing.thumbnailUrl);
    }
    res.json({ data: { id: existing.id, deleted: true } });
  } catch (err) {
    next(err);
  }
});

async function transitionStatus(
  id: string,
  status: FilmmakingVideoStatus,
  note?: string,
  reviewer?: string | null,
) {
  const existing = await prisma.filmmakingVideo.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Video not found');
  const video = await prisma.filmmakingVideo.update({
    where: { id },
    data: {
      status,
      lastCheckedAt: new Date(),
      ...(reviewer
        ? { reviewedBy: reviewer, reviewedAt: new Date() }
        : status === 'APPROVED' || status === 'REJECTED' || status === 'ARCHIVED'
          ? { reviewedAt: new Date() }
          : {}),
      ...(note
        ? {
            classificationReason: existing.classificationReason
              ? `${existing.classificationReason} | ${note}`
              : note,
          }
        : {}),
    },
    include: videoInclude,
  });
  return mapAdminVideo(video);
}

function reviewerFrom(body: unknown): string {
  const value = (body as { reviewedBy?: unknown } | undefined)?.reviewedBy;
  return typeof value === 'string' && value.trim() ? value.trim() : 'admin';
}

/** Publish: visible to visitors in its department. */
adminFilmmakingRouter.post('/videos/:id/approve', async (req, res, next) => {
  try {
    const data = await transitionStatus(req.params.id, 'APPROVED', 'Published by admin', reviewerFrom(req.body));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/** Back to draft: hidden from visitors but kept in the department. */
adminFilmmakingRouter.post('/videos/:id/unpublish', async (req, res, next) => {
  try {
    const data = await transitionStatus(req.params.id, 'PENDING_REVIEW', 'Moved to draft by admin', reviewerFrom(req.body));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/videos/:id/reject', async (req, res, next) => {
  try {
    const reason = req.body?.reason ? String(req.body.reason) : 'Rejected by admin';
    const data = await transitionStatus(req.params.id, 'REJECTED', reason, reviewerFrom(req.body));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/videos/:id/archive', async (req, res, next) => {
  try {
    const data = await transitionStatus(req.params.id, 'ARCHIVED', 'Archived by admin', reviewerFrom(req.body));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/** Record a copyright / correction / removal request and unpublish (archive). Does not bulk-delete. */
adminFilmmakingRouter.post('/videos/:id/removal-request', async (req, res, next) => {
  try {
    const existing = await prisma.filmmakingVideo.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Video not found');
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!note) throw new HttpError(400, 'note is required for removal requests');
    const reviewer = reviewerFrom(req.body);

    const video = await prisma.filmmakingVideo.update({
      where: { id: existing.id },
      data: {
        status: 'ARCHIVED',
        removalRequestedAt: new Date(),
        removalRequestNote: note,
        reviewedBy: reviewer,
        reviewedAt: new Date(),
        lastCheckedAt: new Date(),
        classificationReason: existing.classificationReason
          ? `${existing.classificationReason} | Removal request: ${note}`
          : `Removal request: ${note}`,
      },
      include: videoInclude,
    });
    res.json({ data: mapAdminVideo(video) });
  } catch (err) {
    next(err);
  }
});

// ── Departments ────────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/departments', async (_req, res, next) => {
  try {
    const [rows, published] = await Promise.all([
      prisma.filmmakingDepartment.findMany({
        orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
        include: { _count: { select: { topics: true, videos: true } } },
      }),
      prisma.filmmakingVideoDepartment.groupBy({
        by: ['departmentId'],
        where: { video: { status: 'APPROVED' } },
        _count: { _all: true },
      }),
    ]);
    const publishedById = new Map(published.map((p) => [p.departmentId, p._count._all]));
    res.json({
      data: rows.map((d) => ({ ...d, publishedCount: publishedById.get(d.id) ?? 0 })),
    });
  } catch (err) {
    next(err);
  }
});

async function uniqueDepartmentKeys(name: string): Promise<{ code: string; slug: string }> {
  const base = slugify(name) || `department-${Date.now()}`;
  for (let n = 0; n < 50; n++) {
    const slug = n === 0 ? base : `${base}-${n + 1}`;
    const code = slug.replace(/-/g, '_').toUpperCase();
    const clash = await prisma.filmmakingDepartment.findFirst({
      where: { OR: [{ slug }, { code }] },
      select: { id: true },
    });
    if (!clash) return { code, slug };
  }
  throw new HttpError(409, 'Could not create a unique department key');
}

adminFilmmakingRouter.post('/departments', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const nameEn = optionalText(body.nameEn, 80);
    if (!nameEn) throw new HttpError(400, 'Department name is required');

    const duplicate = await prisma.filmmakingDepartment.findFirst({
      where: { nameEn: { equals: nameEn, mode: 'insensitive' } },
      select: { id: true },
    });
    if (duplicate) throw new HttpError(409, `A department named "${nameEn}" already exists`);

    const keys =
      body.code && body.slug
        ? { code: String(body.code), slug: String(body.slug) }
        : await uniqueDepartmentKeys(nameEn);
    const maxOrder = await prisma.filmmakingDepartment.aggregate({ _max: { displayOrder: true } });

    const data = await prisma.filmmakingDepartment.create({
      data: {
        ...keys,
        nameEn,
        nameKn: optionalText(body.nameKn, 80),
        descriptionEn: optionalText(body.descriptionEn, 2000),
        descriptionKn: optionalText(body.descriptionKn, 2000),
        icon: optionalText(body.icon, 40),
        displayOrder:
          body.displayOrder != null
            ? Number(body.displayOrder)
            : (maxOrder._max.displayOrder ?? 0) + 1,
        isActive: body.isActive !== false,
      },
    });
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
});

/** Persist department order: `ids` top to bottom. */
adminFilmmakingRouter.post('/departments/reorder', async (req, res, next) => {
  try {
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    if (!ids.length) throw new HttpError(400, 'ids is required');
    const found = await prisma.filmmakingDepartment.count({ where: { id: { in: ids } } });
    if (found !== new Set(ids).size || found !== ids.length) {
      throw new HttpError(400, 'Unknown or duplicate department ids');
    }
    await prisma.$transaction(
      ids.map((id, index) =>
        prisma.filmmakingDepartment.update({ where: { id }, data: { displayOrder: index + 1 } }),
      ),
    );
    res.json({ data: { count: ids.length } });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/departments/:id', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (body.nameEn !== undefined && !optionalText(body.nameEn, 80)) {
      throw new HttpError(400, 'Department name cannot be empty');
    }
    const data = await prisma.filmmakingDepartment.update({
      where: { id: req.params.id },
      data: {
        ...(body.code != null ? { code: String(body.code) } : {}),
        ...(body.slug != null ? { slug: String(body.slug) } : {}),
        ...(body.nameEn != null ? { nameEn: optionalText(body.nameEn, 80)! } : {}),
        ...(body.nameKn !== undefined ? { nameKn: optionalText(body.nameKn, 80) } : {}),
        ...(body.descriptionEn !== undefined
          ? { descriptionEn: optionalText(body.descriptionEn, 2000) }
          : {}),
        ...(body.descriptionKn !== undefined
          ? { descriptionKn: optionalText(body.descriptionKn, 2000) }
          : {}),
        ...(body.icon !== undefined ? { icon: optionalText(body.icon, 40) } : {}),
        ...(body.displayOrder != null ? { displayOrder: Number(body.displayOrder) } : {}),
        ...(body.isActive != null ? { isActive: Boolean(body.isActive) } : {}),
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/** Delete an empty department. Departments with tutorials must be emptied (moved) first. */
adminFilmmakingRouter.delete('/departments/:id', async (req, res, next) => {
  try {
    const dept = await prisma.filmmakingDepartment.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { videos: true } } },
    });
    if (!dept) throw new HttpError(404, 'Department not found');
    if (dept._count.videos > 0) {
      throw new HttpError(409, 'Move or delete this department’s tutorials before deleting it');
    }
    await prisma.$transaction([
      prisma.filmmakingTopic.deleteMany({ where: { departmentId: dept.id } }),
      prisma.filmmakingDepartment.delete({ where: { id: dept.id } }),
    ]);
    res.json({ data: { id: dept.id, deleted: true } });
  } catch (err) {
    next(err);
  }
});

// ── Topics CRUD ────────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/topics', async (req, res, next) => {
  try {
    const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId : '';
    const data = await prisma.filmmakingTopic.findMany({
      where: departmentId ? { departmentId } : {},
      orderBy: [{ departmentId: 'asc' }, { displayOrder: 'asc' }],
      include: {
        department: { select: { id: true, code: true, slug: true, nameEn: true } },
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/topics', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!body.departmentId || !body.slug || !body.nameEn) {
      throw new HttpError(400, 'departmentId, slug, and nameEn are required');
    }
    const data = await prisma.filmmakingTopic.create({
      data: {
        departmentId: String(body.departmentId),
        slug: String(body.slug),
        nameEn: String(body.nameEn),
        nameKn: body.nameKn ?? null,
        descriptionEn: body.descriptionEn ?? null,
        descriptionKn: body.descriptionKn ?? null,
        displayOrder: Number(body.displayOrder ?? 0),
        isActive: body.isActive !== false,
      },
    });
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/topics/:id', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const data = await prisma.filmmakingTopic.update({
      where: { id: req.params.id },
      data: {
        ...(body.slug != null ? { slug: String(body.slug) } : {}),
        ...(body.nameEn != null ? { nameEn: String(body.nameEn) } : {}),
        ...(body.nameKn !== undefined ? { nameKn: body.nameKn } : {}),
        ...(body.descriptionEn !== undefined ? { descriptionEn: body.descriptionEn } : {}),
        ...(body.descriptionKn !== undefined ? { descriptionKn: body.descriptionKn } : {}),
        ...(body.displayOrder != null ? { displayOrder: Number(body.displayOrder) } : {}),
        ...(body.isActive != null ? { isActive: Boolean(body.isActive) } : {}),
        ...(body.departmentId != null ? { departmentId: String(body.departmentId) } : {}),
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

// ── Sources CRUD ───────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/sources', async (_req, res, next) => {
  try {
    const data = await prisma.filmmakingEducationalSource.findMany({
      orderBy: [{ authorityLevel: 'desc' }, { name: 'asc' }],
    });
    res.json({
      data: data.map((s) => ({
        ...s,
        reliabilityScore: s.reliabilityScore != null ? Number(s.reliabilityScore) : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/sources', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!body.name || !body.websiteUrl || !body.sourceType) {
      throw new HttpError(400, 'name, websiteUrl, and sourceType are required');
    }
    if (!SOURCE_TYPES.has(body.sourceType)) {
      throw new HttpError(400, 'Invalid sourceType');
    }
    const data = await prisma.filmmakingEducationalSource.create({
      data: {
        name: String(body.name),
        websiteUrl: String(body.websiteUrl),
        sourceType: body.sourceType,
        authorityLevel: Number(body.authorityLevel ?? 50),
        official: Boolean(body.official),
        languageSupport: Array.isArray(body.languageSupport) ? body.languageSupport.map(String) : [],
        departments: Array.isArray(body.departments) ? body.departments.map(String) : [],
        youtubeChannelId: body.youtubeChannelId ?? null,
        apiSupported: Boolean(body.apiSupported),
        embeddingSupported: Boolean(body.embeddingSupported),
        active: body.active !== false,
        reliabilityScore: body.reliabilityScore != null ? Number(body.reliabilityScore) : null,
      },
    });
    res.status(201).json({
      data: {
        ...data,
        reliabilityScore: data.reliabilityScore != null ? Number(data.reliabilityScore) : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/sources/:id', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (body.sourceType != null && !SOURCE_TYPES.has(body.sourceType)) {
      throw new HttpError(400, 'Invalid sourceType');
    }
    const data = await prisma.filmmakingEducationalSource.update({
      where: { id: req.params.id },
      data: {
        ...(body.name != null ? { name: String(body.name) } : {}),
        ...(body.websiteUrl != null ? { websiteUrl: String(body.websiteUrl) } : {}),
        ...(body.sourceType != null ? { sourceType: body.sourceType } : {}),
        ...(body.authorityLevel != null ? { authorityLevel: Number(body.authorityLevel) } : {}),
        ...(body.official != null ? { official: Boolean(body.official) } : {}),
        ...(body.languageSupport != null
          ? { languageSupport: Array.isArray(body.languageSupport) ? body.languageSupport.map(String) : [] }
          : {}),
        ...(body.departments != null
          ? { departments: Array.isArray(body.departments) ? body.departments.map(String) : [] }
          : {}),
        ...(body.youtubeChannelId !== undefined ? { youtubeChannelId: body.youtubeChannelId } : {}),
        ...(body.apiSupported != null ? { apiSupported: Boolean(body.apiSupported) } : {}),
        ...(body.embeddingSupported != null
          ? { embeddingSupported: Boolean(body.embeddingSupported) }
          : {}),
        ...(body.active != null ? { active: Boolean(body.active) } : {}),
        ...(body.reliabilityScore !== undefined
          ? { reliabilityScore: body.reliabilityScore != null ? Number(body.reliabilityScore) : null }
          : {}),
      },
    });
    res.json({
      data: {
        ...data,
        reliabilityScore: data.reliabilityScore != null ? Number(data.reliabilityScore) : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── Source priorities ──────────────────────────────────────────────────────

adminFilmmakingRouter.get('/source-priorities', async (_req, res, next) => {
  try {
    const data = await prisma.filmmakingSourcePriority.findMany({
      orderBy: { priorityScore: 'desc' },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/source-priorities', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!body.category || body.priorityScore == null) {
      throw new HttpError(400, 'category and priorityScore are required');
    }
    if (!SOURCE_TYPES.has(body.category)) {
      throw new HttpError(400, 'Invalid category');
    }
    const data = await prisma.filmmakingSourcePriority.create({
      data: {
        category: body.category,
        priorityScore: Number(body.priorityScore),
        label: body.label ?? null,
      },
    });
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/source-priorities/:id', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (body.category != null && !SOURCE_TYPES.has(body.category)) {
      throw new HttpError(400, 'Invalid category');
    }
    const data = await prisma.filmmakingSourcePriority.update({
      where: { id: req.params.id },
      data: {
        ...(body.category != null ? { category: body.category } : {}),
        ...(body.priorityScore != null ? { priorityScore: Number(body.priorityScore) } : {}),
        ...(body.label !== undefined ? { label: body.label } : {}),
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

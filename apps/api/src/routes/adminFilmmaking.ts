import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import {
  getFilmmakingAgentStatus,
  runFilmmakingAgent,
  stopFilmmakingAgent,
  slugify,
  fetchFilmmakingYoutubeVideos,
  youtubeThumbUrl,
  isFilmmakingYoutubeVideosListEnabled,
  filmmakingDiscoveryDisabledMessage,
  FILMMAKING_DISCOVERY_DISABLED_CODE,
  FILMMAKING_SCRAPE_DISABLED_CODE,
  type FilmmakingAgentAction,
} from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  isAllowlistedEmbedUrl,
  parseFilmmakingUrl,
} from '../lib/filmmakingUrl.js';

export const adminFilmmakingRouter = Router();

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

function isBusyError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === 'FILMMAKING_AGENT_BUSY');
}

function isDiscoveryDisabledError(err: unknown): boolean {
  const code = err && typeof err === 'object' ? (err as { code?: string }).code : undefined;
  return code === FILMMAKING_DISCOVERY_DISABLED_CODE || code === FILMMAKING_SCRAPE_DISABLED_CODE;
}

// ── Dashboard ──────────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      discovered,
      educational,
      approved,
      pendingReview,
      rejected,
      unavailable,
      archived,
      trustedSources,
      duplicateRuns,
      byDeptRaw,
    ] = await Promise.all([
      prisma.filmmakingVideo.count(),
      prisma.filmmakingVideo.count({ where: { isEducational: true } }),
      prisma.filmmakingVideo.count({ where: { status: 'APPROVED' } }),
      prisma.filmmakingVideo.count({ where: { status: 'PENDING_REVIEW' } }),
      prisma.filmmakingVideo.count({ where: { status: 'REJECTED' } }),
      prisma.filmmakingVideo.count({ where: { status: 'UNAVAILABLE' } }),
      prisma.filmmakingVideo.count({ where: { status: 'ARCHIVED' } }),
      prisma.filmmakingEducationalSource.count({ where: { active: true } }),
      prisma.filmmakingAgentRun.aggregate({ _sum: { duplicateCount: true } }),
      prisma.filmmakingDepartment.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, code: true, nameEn: true },
      }),
    ]);

    const byDepartment = await Promise.all(
      byDeptRaw.map(async (d) => ({
        code: d.code,
        nameEn: d.nameEn,
        approved: await prisma.filmmakingVideoDepartment.count({
          where: { departmentId: d.id, video: { status: 'APPROVED' } },
        }),
      })),
    );

    void archived;
    res.json({
      data: {
        discovered,
        educational,
        approved,
        pendingReview,
        rejected,
        duplicates: duplicateRuns._sum.duplicateCount ?? 0,
        unavailable,
        trustedSources,
        byDepartment,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── Agent ──────────────────────────────────────────────────────────────────

adminFilmmakingRouter.get('/agent/status', async (_req, res, next) => {
  try {
    const status = getFilmmakingAgentStatus();
    const lastRun = await prisma.filmmakingAgentRun.findFirst({
      orderBy: { startedAt: 'desc' },
    });
    res.json({
      data: {
        running: status.running,
        activeRunId: status.activeRunId,
        stopRequested: status.stopRequested,
        status: status.status,
        action: status.action,
        phase: status.phase,
        index: status.index,
        total: status.total,
        currentLabel: status.currentLabel,
        counters: status.counters,
        recentOutcomes: status.recentOutcomes,
        error: status.error,
        lastRun,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/agent/run', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const action = String(body.action ?? 'discovery') as FilmmakingAgentAction;
    const allowed: FilmmakingAgentAction[] = [
      'discovery',
      'classification',
      'availability',
      'revalidate',
    ];
    if (!allowed.includes(action)) {
      throw new HttpError(400, 'action must be discovery|classification|availability|revalidate');
    }

    if (action === 'discovery') {
      throw new HttpError(403, filmmakingDiscoveryDisabledMessage());
    }

    if (getFilmmakingAgentStatus().running) {
      throw new HttpError(409, 'Filmmaking agent is already running');
    }

    const runPromise = runFilmmakingAgent({
      action,
      language: body.language,
      departmentCodes: Array.isArray(body.departmentCodes) ? body.departmentCodes : undefined,
      trustedSourcesOnly: Boolean(body.trustedSourcesOnly),
      publishedAfter: body.publishedAfter ? String(body.publishedAfter) : undefined,
      limit: body.limit != null ? Number(body.limit) : undefined,
      prisma,
    });

    // Wait until run row exists (or fails fast with BUSY / credentials)
    let runId: string | null = null;
    for (let i = 0; i < 100; i++) {
      const st = getFilmmakingAgentStatus();
      if (st.activeRunId) {
        runId = st.activeRunId;
        break;
      }
      const raced = await Promise.race([
        runPromise.then(
          (r) => ({ kind: 'done' as const, r }),
          (e) => ({ kind: 'err' as const, e }),
        ),
        new Promise<{ kind: 'wait' }>((r) => setTimeout(() => r({ kind: 'wait' }), 25)),
      ]);
      if (raced.kind === 'err') {
        if (isBusyError(raced.e)) throw new HttpError(409, 'Filmmaking agent is already running');
        if (isDiscoveryDisabledError(raced.e)) {
          throw new HttpError(403, filmmakingDiscoveryDisabledMessage());
        }
        throw raced.e;
      }
      if (raced.kind === 'done') {
        res.status(200).json({
          data: { runId: raced.r.runId, status: raced.r.status },
        });
        return;
      }
    }

    if (!runId) {
      const result = await runPromise;
      res.status(200).json({ data: { runId: result.runId, status: result.status } });
      return;
    }

    // Let the agent continue in background; surface RUNNING
    void runPromise.catch((e) => console.error('[filmmaking-agent]', e));
    res.status(202).json({ data: { runId, status: 'RUNNING' } });
  } catch (err) {
    if (isBusyError(err)) {
      next(new HttpError(409, 'Filmmaking agent is already running'));
      return;
    }
    next(err);
  }
});

adminFilmmakingRouter.post('/agent/stop', async (_req, res, next) => {
  try {
    const result = stopFilmmakingAgent();
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.get('/agent/runs', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const [total, items] = await Promise.all([
      prisma.filmmakingAgentRun.count(),
      prisma.filmmakingAgentRun.findMany({
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    res.json({ data: { items, page, limit, total } });
  } catch (err) {
    next(err);
  }
});

// ── Manual submit ──────────────────────────────────────────────────────────

adminFilmmakingRouter.post('/videos/submit', async (req, res, next) => {
  try {
    const url = String(req.body?.url ?? '').trim();
    if (!url) throw new HttpError(400, 'url is required');

    const parsed = parseFilmmakingUrl(url);
    if (!parsed) throw new HttpError(400, 'Invalid or non-allowlisted video URL (YouTube/Vimeo only)');

    const existing = await prisma.filmmakingVideo.findUnique({
      where: {
        platform_externalVideoId: {
          platform: parsed.platform,
          externalVideoId: parsed.externalVideoId,
        },
      },
    });
    if (existing) throw new HttpError(409, 'Duplicate video for this platform and external id');

    const editorialTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const learningNotes =
      typeof req.body?.learningNotes === 'string' ? req.body.learningNotes.trim() || null : null;
    const submittedBy =
      typeof req.body?.submittedBy === 'string' ? req.body.submittedBy.trim() || null : null;

    // Do not invent titles. Optional single-ID videos.list only when policy env is on.
    let title = editorialTitle;
    let description: string | null = null;
    let thumbnailUrl: string | null = null;
    let channelName: string | null = null;
    let channelId: string | null = null;
    let channelUrl: string | null = null;
    let durationSeconds: number | null = null;
    let publishedAt: Date | null = null;
    let metaSource = 'editorial_only';

    if (parsed.platform === 'YOUTUBE' && isFilmmakingYoutubeVideosListEnabled()) {
      const [meta] = await fetchFilmmakingYoutubeVideos([parsed.externalVideoId]);
      if (meta?.available) {
        metaSource = 'youtube_videos_list';
        if (!title) title = meta.title?.trim() || '';
        description = meta.description || null;
        thumbnailUrl = meta.thumbnailUrl ?? youtubeThumbUrl(parsed.externalVideoId);
        channelName = meta.channelTitle ?? null;
        channelId = meta.channelId ?? null;
        channelUrl = meta.channelId
          ? `https://www.youtube.com/channel/${meta.channelId}`
          : null;
        durationSeconds = meta.durationSeconds ?? null;
        publishedAt = meta.publishedAt ? new Date(meta.publishedAt) : null;
      }
    }

    if (!title) {
      throw new HttpError(
        400,
        'title is required (editorial title). Enable FILMMAKING_YOUTUBE_VIDEOS_LIST_ENABLED only after API use-case approval to fill metadata from videos.list.',
      );
    }

    const departmentCodes: string[] = Array.isArray(req.body?.departmentCodes)
      ? req.body.departmentCodes.map(String)
      : [];
    const topicSlugs: string[] = Array.isArray(req.body?.topicSlugs)
      ? req.body.topicSlugs.map(String)
      : [];

    const departments = departmentCodes.length
      ? await prisma.filmmakingDepartment.findMany({
          where: { code: { in: departmentCodes }, isActive: true },
        })
      : [];
    const topics = topicSlugs.length
      ? await prisma.filmmakingTopic.findMany({
          where: { slug: { in: topicSlugs }, isActive: true },
        })
      : [];

    const slug = await uniqueVideoSlug(title);
    const video = await prisma.filmmakingVideo.create({
      data: {
        title,
        titleEn: title,
        slug,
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
        language: 'ENGLISH',
        durationSeconds,
        publishedAt,
        contentType: 'TUTORIAL',
        isEducational: true,
        status: 'PENDING_REVIEW',
        sourceUrl: parsed.videoUrl,
        discoveredAt: new Date(),
        lastCheckedAt: new Date(),
        classificationReason: `Manual admin submit (${metaSource})`,
        learningNotes,
        reviewedBy: submittedBy,
        departments: {
          create: departments.map((d) => ({ departmentId: d.id, confidenceScore: 1 })),
        },
        topics: {
          create: topics.map((t) => ({ topicId: t.id, confidenceScore: 1 })),
        },
        evidence: {
          create: [
            {
              evidenceType: 'SOURCE_METADATA',
              sourceUrl: parsed.videoUrl,
              evidenceText: `Manual admin URL submit; metadata=${metaSource}; no page scrape; no download`,
              confidenceScore: 1,
            },
          ],
        },
      },
      include: videoInclude,
    });

    res.status(201).json({ data: mapAdminVideo(video) });
  } catch (err) {
    next(err);
  }
});

// ── Videos review / library ────────────────────────────────────────────────

adminFilmmakingRouter.get('/videos', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30) || 30));
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const search =
      (typeof req.query.search === 'string' ? req.query.search.trim() : '') ||
      (typeof req.query.q === 'string' ? req.query.q.trim() : '');

    const where: Prisma.FilmmakingVideoWhereInput = {};
    if (status && status !== 'ALL' && VIDEO_STATUSES.has(status)) {
      where.status = status as FilmmakingVideoStatus;
    }
    if (department) {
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

    const [total, rows] = await Promise.all([
      prisma.filmmakingVideo.count({ where }),
      prisma.filmmakingVideo.findMany({
        where,
        include: videoInclude,
        orderBy: [{ discoveredAt: 'desc' }, { createdAt: 'desc' }],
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
    const existing = await prisma.filmmakingVideo.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Video not found');

    const body = req.body ?? {};
    if (body.embedUrl != null && !isAllowlistedEmbedUrl(String(body.embedUrl))) {
      throw new HttpError(400, 'embedUrl must be an allowlisted YouTube/Vimeo embed');
    }

    if (Array.isArray(body.departmentCodes) || Array.isArray(body.departmentSlugs)) {
      const codes = Array.isArray(body.departmentCodes) ? body.departmentCodes.map(String) : [];
      const slugs = Array.isArray(body.departmentSlugs) ? body.departmentSlugs.map(String) : [];
      const depts =
        codes.length || slugs.length
          ? await prisma.filmmakingDepartment.findMany({
              where: {
                OR: [
                  ...(codes.length ? [{ code: { in: codes } }] : []),
                  ...(slugs.length ? [{ slug: { in: slugs } }] : []),
                ],
              },
            })
          : [];
      await prisma.filmmakingVideoDepartment.deleteMany({ where: { videoId: existing.id } });
      if (depts.length) {
        await prisma.filmmakingVideoDepartment.createMany({
          data: depts.map((d) => ({ videoId: existing.id, departmentId: d.id, confidenceScore: 1 })),
        });
      }
    }

    if (Array.isArray(body.topicSlugs) || Array.isArray(body.topicIds)) {
      const slugs = Array.isArray(body.topicSlugs) ? body.topicSlugs.map(String) : [];
      const ids = Array.isArray(body.topicIds) ? body.topicIds.map(String) : [];
      const topics =
        slugs.length || ids.length
          ? await prisma.filmmakingTopic.findMany({
              where: {
                OR: [
                  ...(slugs.length ? [{ slug: { in: slugs } }] : []),
                  ...(ids.length ? [{ id: { in: ids } }] : []),
                ],
              },
            })
          : [];
      await prisma.filmmakingVideoTopic.deleteMany({ where: { videoId: existing.id } });
      if (topics.length) {
        await prisma.filmmakingVideoTopic.createMany({
          data: topics.map((t) => ({ videoId: existing.id, topicId: t.id, confidenceScore: 1 })),
        });
      }
    }

    const data: Prisma.FilmmakingVideoUpdateInput = {};
    if (body.title != null) data.title = String(body.title);
    if (body.titleEn !== undefined) data.titleEn = body.titleEn;
    if (body.titleKn !== undefined) data.titleKn = body.titleKn;
    if (body.description !== undefined) data.description = body.description;
    if (body.descriptionEn !== undefined) data.descriptionEn = body.descriptionEn;
    if (body.descriptionKn !== undefined) data.descriptionKn = body.descriptionKn;
    if (body.learningNotes !== undefined) data.learningNotes = body.learningNotes;
    if (body.channelName !== undefined) data.channelName = body.channelName;
    if (body.channelUrl !== undefined) data.channelUrl = body.channelUrl;
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = body.thumbnailUrl;
    if (body.removalRequestNote !== undefined) data.removalRequestNote = body.removalRequestNote;
    if (body.contentType != null && CONTENT_TYPES.has(body.contentType)) {
      data.contentType = body.contentType;
    }
    if (body.language != null && LEARNING_LANGUAGES.has(body.language)) {
      data.language = body.language;
    }
    if (body.classificationReason !== undefined) data.classificationReason = body.classificationReason;
    if (body.channelName !== undefined) data.channelName = body.channelName;
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = body.thumbnailUrl;
    // Never accept arbitrary embed hosts — only allowlisted or omit
    if (body.embedUrl != null && isAllowlistedEmbedUrl(String(body.embedUrl))) {
      data.embedUrl = String(body.embedUrl);
    }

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

adminFilmmakingRouter.post('/videos/:id/approve', async (req, res, next) => {
  try {
    const reviewer =
      typeof req.body?.reviewedBy === 'string' ? req.body.reviewedBy.trim() : 'admin';
    const data = await transitionStatus(req.params.id, 'APPROVED', 'Approved by admin', reviewer);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/videos/:id/reject', async (req, res, next) => {
  try {
    const reason = req.body?.reason ? String(req.body.reason) : 'Rejected by admin';
    const reviewer =
      typeof req.body?.reviewedBy === 'string' ? req.body.reviewedBy.trim() : 'admin';
    const data = await transitionStatus(req.params.id, 'REJECTED', reason, reviewer);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/videos/:id/archive', async (req, res, next) => {
  try {
    const reviewer =
      typeof req.body?.reviewedBy === 'string' ? req.body.reviewedBy.trim() : 'admin';
    const data = await transitionStatus(req.params.id, 'ARCHIVED', 'Archived by admin', reviewer);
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
    const reviewer =
      typeof req.body?.reviewedBy === 'string' ? req.body.reviewedBy.trim() : 'admin';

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

adminFilmmakingRouter.post('/videos/:id/recheck', async (req, res, next) => {
  try {
    const existing = await prisma.filmmakingVideo.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Video not found');

    if (existing.platform === 'YOUTUBE') {
      const [meta] = await fetchFilmmakingYoutubeVideos([existing.externalVideoId]);
      if (!meta?.checked) {
        throw new HttpError(503, 'Could not reach YouTube to verify this video. Try again later.');
      }
      if (!meta.available) {
        const data = await transitionStatus(existing.id, 'UNAVAILABLE', 'Recheck: unavailable on YouTube');
        res.json({ data });
        return;
      }
      const nextStatus: FilmmakingVideoStatus =
        existing.status === 'UNAVAILABLE' || existing.status === 'REJECTED'
          ? 'PENDING_REVIEW'
          : existing.status === 'APPROVED'
            ? 'APPROVED'
            : 'PENDING_REVIEW';
      const video = await prisma.filmmakingVideo.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          title: meta.title || existing.title,
          description: meta.description || existing.description,
          thumbnailUrl: meta.thumbnailUrl ?? existing.thumbnailUrl,
          durationSeconds: meta.durationSeconds ?? existing.durationSeconds,
          channelName: meta.channelTitle ?? existing.channelName,
          channelId: meta.channelId ?? existing.channelId,
          lastCheckedAt: new Date(),
        },
        include: videoInclude,
      });
      res.json({ data: mapAdminVideo(video) });
      return;
    }

    const data = await transitionStatus(existing.id, 'PENDING_REVIEW', 'Recheck requested');
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

// ── Departments CRUD ───────────────────────────────────────────────────────

adminFilmmakingRouter.get('/departments', async (_req, res, next) => {
  try {
    const data = await prisma.filmmakingDepartment.findMany({
      orderBy: { displayOrder: 'asc' },
      include: { _count: { select: { topics: true, videos: true } } },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.post('/departments', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!body.code || !body.slug || !body.nameEn) {
      throw new HttpError(400, 'code, slug, and nameEn are required');
    }
    const data = await prisma.filmmakingDepartment.create({
      data: {
        code: String(body.code),
        slug: String(body.slug),
        nameEn: String(body.nameEn),
        nameKn: body.nameKn ?? null,
        descriptionEn: body.descriptionEn ?? null,
        descriptionKn: body.descriptionKn ?? null,
        icon: body.icon ?? null,
        displayOrder: Number(body.displayOrder ?? 0),
        isActive: body.isActive !== false,
      },
    });
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
});

adminFilmmakingRouter.patch('/departments/:id', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const data = await prisma.filmmakingDepartment.update({
      where: { id: req.params.id },
      data: {
        ...(body.code != null ? { code: String(body.code) } : {}),
        ...(body.slug != null ? { slug: String(body.slug) } : {}),
        ...(body.nameEn != null ? { nameEn: String(body.nameEn) } : {}),
        ...(body.nameKn !== undefined ? { nameKn: body.nameKn } : {}),
        ...(body.descriptionEn !== undefined ? { descriptionEn: body.descriptionEn } : {}),
        ...(body.descriptionKn !== undefined ? { descriptionKn: body.descriptionKn } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.displayOrder != null ? { displayOrder: Number(body.displayOrder) } : {}),
        ...(body.isActive != null ? { isActive: Boolean(body.isActive) } : {}),
      },
    });
    res.json({ data });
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

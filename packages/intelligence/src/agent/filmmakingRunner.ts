/**
 * Filmmaking Learning Hub Intelligence Agent
 *
 * Actions: discovery | classification | availability | revalidate
 * Single-flight lock — concurrent starts throw FILMMAKING_AGENT_BUSY.
 * Never auto-approves; no difficulty fields.
 * Discovery defaults favor quality over volume (capped queries / maxResults).
 */

import type {
  FilmmakingDepartment,
  FilmmakingTopic,
  LearningLanguage,
  PrismaClient,
  VideoContentType,
} from '@prisma/client';
import { slugify, normalizeText } from '../utils/normalize.js';
import {
  fetchFilmmakingYoutubeVideos,
  youtubeWatchUrl,
  youtubeEmbedUrl,
  youtubeThumbUrl,
  type FilmmakingYoutubeSearchHit,
} from '@chitrapata/database';
import {
  requestFilmmakingScrapeStop,
  runFilmmakingBrowserScrape,
} from './filmmakingBrowserScrape.js';
import {
  FILMMAKING_DISCOVERY_DISABLED_CODE,
  filmmakingDiscoveryDisabledMessage,
  isFilmmakingBrowserScrapeEnabled,
  isFilmmakingYoutubeSearchDiscoveryEnabled,
} from './filmmakingCollectionPolicy.js';
import { AGENT_IDS } from './agentRegistry.js';
import { assertAgentExecutionAllowed } from './agentExecutionGuard.js';

export type FilmmakingAgentAction =
  | 'discovery'
  | 'classification'
  | 'availability'
  | 'revalidate';

export type FilmmakingAgentOptions = {
  action: FilmmakingAgentAction;
  language?: LearningLanguage | string;
  departmentCodes?: string[];
  trustedSourcesOnly?: boolean;
  publishedAfter?: string;
  prisma: PrismaClient;
  /** Cap queries / videos per run (tests / quota). */
  limit?: number;
};

export type FilmmakingAgentResult = {
  runId: string;
  status: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  queryCount: number;
  discoveredCount: number;
  educationalCount: number;
  duplicateCount: number;
  reviewCount: number;
  approvedCount: number;
  rejectedCount: number;
  errorMessage?: string;
};

export type FilmmakingAgentStatus = {
  running: boolean;
  activeRunId: string | null;
  stopRequested: boolean;
  /** Live / last-run progress for Intelligence Center UI */
  status: 'idle' | 'running' | 'completed' | 'failed' | 'stopped';
  action: FilmmakingAgentAction | null;
  phase: string;
  index: number;
  total: number;
  currentLabel: string | null;
  counters: {
    queryCount: number;
    discoveredCount: number;
    educationalCount: number;
    duplicateCount: number;
    reviewCount: number;
    approvedCount: number;
    rejectedCount: number;
  };
  recentOutcomes: {
    title: string;
    outcome: string;
    reason?: string;
  }[];
  error: string | null;
};

const EMPTY_COUNTERS = {
  queryCount: 0,
  discoveredCount: 0,
  educationalCount: 0,
  duplicateCount: 0,
  reviewCount: 0,
  approvedCount: 0,
  rejectedCount: 0,
};

let lockHeld = false;
let activeRunId: string | null = null;
let stopRequested = false;

let progressStatus: FilmmakingAgentStatus['status'] = 'idle';
let progressAction: FilmmakingAgentAction | null = null;
let progressPhase = '';
let progressIndex = 0;
let progressTotal = 0;
let progressCurrent: string | null = null;
let progressCounters = { ...EMPTY_COUNTERS };
let progressOutcomes: FilmmakingAgentStatus['recentOutcomes'] = [];
let progressError: string | null = null;

function resetProgress(action: FilmmakingAgentAction) {
  progressStatus = 'running';
  progressAction = action;
  progressPhase = 'starting';
  progressIndex = 0;
  progressTotal = 0;
  progressCurrent = null;
  progressCounters = { ...EMPTY_COUNTERS };
  progressOutcomes = [];
  progressError = null;
}

function pushOutcome(title: string, outcome: string, reason?: string) {
  progressOutcomes.push({ title, outcome, reason });
  if (progressOutcomes.length > 20) progressOutcomes = progressOutcomes.slice(-20);
}

function syncCounters(counters: typeof EMPTY_COUNTERS) {
  progressCounters = { ...counters };
}

export function getFilmmakingAgentStatus(): FilmmakingAgentStatus {
  return {
    running: lockHeld,
    activeRunId,
    stopRequested,
    status: lockHeld ? 'running' : progressStatus,
    action: progressAction,
    phase: progressPhase,
    index: progressIndex,
    total: progressTotal,
    currentLabel: progressCurrent,
    counters: { ...progressCounters },
    recentOutcomes: [...progressOutcomes],
    error: progressError,
  };
}

const REJECT_PATTERNS =
  /\b(movie\s*review|film\s*review|trailer\s*reaction|reaction\s*video|reacts?\s+to|celebrity\s+gossip|box\s*office|full\s*movie|music\s*video|lyric\s*video|official\s*trailer|teaser\s*trailer|news\s+update|breaking\s+news)\b/i;

const ENTERTAINMENT_PATTERNS =
  /\b(review|trailer|reaction|news|song|lyrics?|juke\s*box|promo|teaser|shorts?|clip|mashup|comedy\s+sketch)\b/i;

const ANALYSIS_KEYWORDS =
  /\b(analysis|analyze|analysing|breakdown|tutorial|masterclass|workshop|lecture|lesson|course|how\s+to|explained|technique|craft|teaching|education|learn|guide|tips?|fundamentals?|cinematograph|screenwrit|directing|film\s+score|composition)\b/i;

const DEPARTMENT_KEYWORDS: Record<string, string[]> = {
  SCRIPT_WRITING: [
    'screenwrit',
    'scriptwrit',
    'screenplay',
    'dialogue',
    'story structure',
    'character arc',
    'logline',
    'treatment',
    'beat sheet',
    'three act',
    'writing for film',
  ],
  DIRECTION: [
    'film direct',
    'directing',
    'director',
    'blocking',
    'mise en scene',
    'mise-en-scene',
    'coverage',
    'shot list',
    'rehearsal',
    'actor direction',
    'storyboard',
  ],
  CINEMATOGRAPHY: [
    'cinematograph',
    'camera',
    'lighting',
    'exposure',
    'lens',
    'composition',
    'color grade',
    'colour grade',
    'gaffer',
    'dof',
    'depth of field',
    'camera movement',
  ],
  MUSIC_COMPOSITION: [
    'film score',
    'film scoring',
    'soundtrack',
    'composer',
    'orchestration',
    'music composition',
    'leitmotif',
    'scoring for film',
    'film music',
    'underscore',
  ],
};

/** Cooperative stop — active loops check stopRequested; also signal browser scraper. */
export function stopFilmmakingAgent(): { stopped: boolean; activeRunId: string | null } {
  if (!lockHeld) return { stopped: false, activeRunId: null };
  stopRequested = true;
  requestFilmmakingScrapeStop();
  return { stopped: true, activeRunId };
}

function busyError(): Error {
  return Object.assign(new Error('Filmmaking agent is already running'), {
    code: 'FILMMAKING_AGENT_BUSY',
  });
}

function checkStop() {
  if (stopRequested) {
    throw Object.assign(new Error('Filmmaking agent stop requested'), {
      code: 'FILMMAKING_AGENT_STOPPED',
    });
  }
}

async function uniqueVideoSlug(prisma: PrismaClient, base: string): Promise<string> {
  let slug = slugify(base) || `filmmaking-${Date.now()}`;
  slug = slug.slice(0, 80);
  let n = 0;
  while (await prisma.filmmakingVideo.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base).slice(0, 70)}-${n}`;
  }
  return slug;
}

function inferContentType(text: string): VideoContentType {
  const t = text.toLowerCase();
  if (/\bmasterclass\b/.test(t)) return 'MASTERCLASS';
  if (/\bworkshop\b/.test(t)) return 'WORKSHOP';
  if (/\blecture\b/.test(t)) return 'LECTURE';
  if (/\bcourse\b/.test(t)) return 'COURSE';
  if (/\bbreakdown\b/.test(t)) return 'BREAKDOWN';
  if (/\bscene\s+analysis\b/.test(t)) return 'SCENE_ANALYSIS';
  if (/\bcase\s+study\b/.test(t)) return 'CASE_STUDY';
  if (/\binterview\b/.test(t)) return 'INTERVIEW';
  if (/\bdocumentary\b/.test(t)) return 'DOCUMENTARY';
  if (/\btutorial\b|\bhow\s+to\b/.test(t)) return 'TUTORIAL';
  return 'OTHER';
}

/** Deterministic educational filter — reject entertainment unless analysis keywords present. */
export function passesEducationalFilter(title: string, description: string): {
  ok: boolean;
  reason: string;
} {
  const text = `${title}\n${description}`;
  if (REJECT_PATTERNS.test(text) && !ANALYSIS_KEYWORDS.test(text)) {
    return { ok: false, reason: 'Rejected entertainment/news/trailer pattern without teaching signal' };
  }
  if (ENTERTAINMENT_PATTERNS.test(text) && !ANALYSIS_KEYWORDS.test(text)) {
    return { ok: false, reason: 'Rejected non-educational entertainment keywords' };
  }
  if (!ANALYSIS_KEYWORDS.test(text)) {
    return { ok: false, reason: 'Missing educational/teaching keywords' };
  }
  return { ok: true, reason: 'Educational teaching signals detected' };
}

/** English-first heuristic for MVP discovery. */
export function passesEnglishHeuristic(title: string, description: string): {
  ok: boolean;
  confidence: number;
  reason: string;
} {
  const text = `${title} ${description}`;
  if (/[\u0C80-\u0CFF]/.test(text) && !/[a-zA-Z]{4,}/.test(text)) {
    return { ok: false, confidence: 0.2, reason: 'Primarily non-Latin / Kannada-only without English' };
  }
  if (/[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F]/.test(text) && !/[a-zA-Z]{8,}/.test(text)) {
    return { ok: false, confidence: 0.25, reason: 'Indic script dominant without enough English' };
  }
  const latin = (text.match(/[a-zA-Z]/g) ?? []).length;
  const total = text.replace(/\s/g, '').length || 1;
  const ratio = latin / total;
  if (ratio < 0.35) {
    return { ok: false, confidence: ratio, reason: 'Low Latin-script ratio for English filter' };
  }
  return { ok: true, confidence: Math.min(0.95, 0.5 + ratio * 0.5), reason: 'English heuristic passed' };
}

export function classifyDepartmentCodes(
  text: string,
  searchDeptCode: string | null,
): { codes: string[]; scores: Record<string, number> } {
  const n = normalizeText(text);
  const scores: Record<string, number> = {};
  for (const [code, kws] of Object.entries(DEPARTMENT_KEYWORDS)) {
    let s = 0;
    for (const kw of kws) {
      if (n.includes(normalizeText(kw))) s += 1;
    }
    if (searchDeptCode && code === searchDeptCode) s += 2;
    scores[code] = s;
  }
  const ranked = Object.entries(scores)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!ranked.length && searchDeptCode) {
    return { codes: [searchDeptCode], scores };
  }
  const codes = ranked.slice(0, 2).map(([c]) => c);
  return { codes, scores };
}

export function matchTopicsByKeywordOverlap(
  text: string,
  topics: FilmmakingTopic[],
  max = 4,
): { topicId: string; score: number }[] {
  const n = normalizeText(text);
  const scored: { topicId: string; score: number }[] = [];
  for (const topic of topics) {
    const name = normalizeText(topic.nameEn);
    const slug = normalizeText(topic.slug.replace(/-/g, ' '));
    let score = 0;
    if (name && n.includes(name)) score += 3;
    if (slug && n.includes(slug)) score += 2;
    const tokens = name.split(' ').filter((t) => t.length > 3);
    for (const tok of tokens) {
      if (n.includes(tok)) score += 1;
    }
    if (score > 0) scored.push({ topicId: topic.id, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, max);
}

async function runDiscovery(
  prisma: PrismaClient,
  opts: FilmmakingAgentOptions,
  counters: {
    queryCount: number;
    discoveredCount: number;
    educationalCount: number;
    duplicateCount: number;
    reviewCount: number;
  },
): Promise<void> {
  // Compliance: browser scrape off; multi-channel search.list not approved for enablement.
  if (!isFilmmakingBrowserScrapeEnabled() && !isFilmmakingYoutubeSearchDiscoveryEnabled()) {
    void prisma;
    progressPhase = 'disabled';
    progressCurrent = 'Discovery disabled — use admin URL submit';
    progressError = filmmakingDiscoveryDisabledMessage();
    throw Object.assign(new Error(filmmakingDiscoveryDisabledMessage()), {
      code: FILMMAKING_DISCOVERY_DISABLED_CODE,
    });
  }

  if (isFilmmakingYoutubeSearchDiscoveryEnabled()) {
    throw Object.assign(
      new Error(
        'YouTube search.list discovery is documented but not enabled. See docs/filmmaking-youtube-api-use-case.md.',
      ),
      { code: FILMMAKING_DISCOVERY_DISABLED_CODE },
    );
  }

  // Non-production escape hatch only (never production): browser scrape.
  progressPhase = 'browser_scrape';
  progressCurrent = 'Opening YouTube in Chromium…';

  const result = await runFilmmakingBrowserScrape({
    limit: opts.limit ?? 24,
    perQuery: 5,
    trustedOnly: opts.trustedSourcesOnly !== false,
    shouldStop: () => stopRequested,
    onProgress: (p) => {
      if (p.index != null) progressIndex = p.index;
      if (p.total != null) progressTotal = p.total;
      if (p.phase) progressPhase = p.phase;
      if (p.currentLabel !== undefined) progressCurrent = p.currentLabel;
      if (p.counters) {
        counters.queryCount = p.counters.queryCount ?? counters.queryCount;
        counters.discoveredCount = p.counters.discoveredCount ?? counters.discoveredCount;
        counters.educationalCount = p.counters.educationalCount ?? counters.educationalCount;
        counters.duplicateCount = p.counters.duplicateCount ?? counters.duplicateCount;
        counters.reviewCount = p.counters.reviewCount ?? counters.reviewCount;
        syncCounters({
          queryCount: counters.queryCount,
          discoveredCount: counters.discoveredCount,
          educationalCount: counters.educationalCount,
          duplicateCount: counters.duplicateCount,
          reviewCount: counters.reviewCount,
          approvedCount: 0,
          rejectedCount: 0,
        });
      }
      if (p.recentOutcomes?.length) {
        progressOutcomes = p.recentOutcomes.map((o) => ({
          title: o.title,
          outcome: o.outcome,
          reason: o.reason,
        }));
      }
      if (p.error) progressError = p.error;
    },
  });

  counters.queryCount = result.counters.queryCount ?? counters.queryCount;
  counters.discoveredCount = result.counters.discoveredCount ?? counters.discoveredCount;
  counters.educationalCount = result.counters.educationalCount ?? counters.educationalCount;
  counters.duplicateCount = result.counters.duplicateCount ?? counters.duplicateCount;
  counters.reviewCount = result.counters.reviewCount ?? counters.reviewCount;
  syncCounters({
    queryCount: counters.queryCount,
    discoveredCount: counters.discoveredCount,
    educationalCount: counters.educationalCount,
    duplicateCount: counters.duplicateCount,
    reviewCount: counters.reviewCount,
    approvedCount: 0,
    rejectedCount: 0,
  });

  if (result.status === 'CANCELLED') {
    stopRequested = true;
    throw Object.assign(new Error(result.errorMessage || 'Filmmaking scrape stopped'), {
      code: 'FILMMAKING_AGENT_STOPPED',
    });
  }
  if (result.status === 'FAILED') {
    throw Object.assign(
      new Error(result.errorMessage || 'Filmmaking browser scrape failed'),
      { code: 'FILMMAKING_SCRAPE_FAILED' },
    );
  }

  // prisma kept for signature parity / future hybrid paths
  void prisma;
}

async function processDiscoveryHit(
  prisma: PrismaClient,
  hit: FilmmakingYoutubeSearchHit,
  searchDept: FilmmakingDepartment & { topics: FilmmakingTopic[] },
  counters: {
    discoveredCount: number;
    educationalCount: number;
    duplicateCount: number;
    reviewCount: number;
  },
  ctx: {
    trustedSourcesOnly: boolean;
    channelIdSet: Set<string>;
    sourceByChannel: Map<string, { id: string; name: string }>;
    language: LearningLanguage;
  },
): Promise<void> {
  counters.discoveredCount += 1;

  const existing = await prisma.filmmakingVideo.findUnique({
    where: {
      platform_externalVideoId: {
        platform: 'YOUTUBE',
        externalVideoId: hit.videoId,
      },
    },
  });
  if (existing) {
    counters.duplicateCount += 1;
    pushOutcome(hit.title || hit.videoId, 'duplicate');
    return;
  }

  if (ctx.trustedSourcesOnly && hit.channelId && !ctx.channelIdSet.has(hit.channelId)) {
    // Soft preference: still allow if channel unknown but skip strict trusted-only miss
    // When trustedSourcesOnly and we have a registry, skip unknown channels.
    if (ctx.channelIdSet.size > 0) {
      pushOutcome(hit.title || hit.videoId, 'skipped', 'not in trusted channel registry');
      return;
    }
  }

  const edu = passesEducationalFilter(hit.title, hit.description);
  if (!edu.ok) {
    pushOutcome(hit.title || hit.videoId, 'rejected', edu.reason);
    return;
  }

  const eng = passesEnglishHeuristic(hit.title, hit.description);
  if (!eng.ok && ctx.language === 'ENGLISH') {
    pushOutcome(hit.title || hit.videoId, 'rejected', 'failed English heuristic');
    return;
  }

  counters.educationalCount += 1;

  const blob = `${hit.title}\n${hit.description}\n${hit.channelTitle ?? ''}`;
  const { codes } = classifyDepartmentCodes(blob, searchDept.code);
  const allDepts = await prisma.filmmakingDepartment.findMany({
    where: { code: { in: codes.length ? codes : [searchDept.code] }, isActive: true },
    include: { topics: { where: { isActive: true } } },
  });
  const topicPool = allDepts.flatMap((d) => d.topics);
  const topicMatches = matchTopicsByKeywordOverlap(blob, topicPool);

  const contentType = inferContentType(blob);
  const relevance = Math.min(
    99,
    40 + topicMatches.reduce((a, t) => a + t.score, 0) * 5 + (edu.ok ? 15 : 0),
  );
  const quality = Math.min(99, 45 + (eng.confidence * 30) + (hit.channelTitle ? 5 : 0));

  const source = hit.channelId ? ctx.sourceByChannel.get(hit.channelId) : undefined;
  const slug = await uniqueVideoSlug(prisma, hit.title);
  const reason = [
    edu.reason,
    eng.reason,
    `Departments: ${(codes.length ? codes : [searchDept.code]).join(', ')}`,
    `Content type: ${contentType}`,
  ].join(' | ');

  const video = await prisma.filmmakingVideo.create({
    data: {
      title: hit.title.slice(0, 500),
      titleEn: hit.title.slice(0, 500),
      slug,
      description: hit.description.slice(0, 8000) || null,
      descriptionEn: hit.description.slice(0, 8000) || null,
      platform: 'YOUTUBE',
      externalVideoId: hit.videoId,
      videoUrl: youtubeWatchUrl(hit.videoId),
      embedUrl: youtubeEmbedUrl(hit.videoId),
      thumbnailUrl: hit.thumbnailUrl ?? youtubeThumbUrl(hit.videoId),
      channelName: hit.channelTitle ?? null,
      channelId: hit.channelId ?? null,
      channelUrl: hit.channelId
        ? `https://www.youtube.com/channel/${hit.channelId}`
        : null,
      language: ctx.language,
      languageConfidence: eng.confidence,
      publishedAt: hit.publishedAt ? new Date(hit.publishedAt) : null,
      contentType,
      qualityScore: quality,
      relevanceScore: relevance,
      isEducational: true,
      status: 'PENDING_REVIEW',
      sourceId: source?.id ?? null,
      sourceUrl: youtubeWatchUrl(hit.videoId),
      discoveredAt: new Date(),
      lastCheckedAt: new Date(),
      classificationReason: reason,
      departments: {
        create: (allDepts.length ? allDepts : [searchDept]).map((d) => ({
          departmentId: d.id,
          confidenceScore: d.code === searchDept.code ? 0.85 : 0.55,
        })),
      },
      topics: {
        create: topicMatches.map((t) => ({
          topicId: t.topicId,
          confidenceScore: Math.min(0.95, 0.4 + t.score * 0.1),
        })),
      },
      evidence: {
        create: [
          {
            evidenceType: 'SOURCE_METADATA',
            sourceUrl: youtubeWatchUrl(hit.videoId),
            evidenceText: `YouTube search hit: ${hit.title}`,
            confidenceScore: 0.9,
          },
          {
            evidenceType: 'EDUCATIONAL_EVIDENCE',
            evidenceText: edu.reason,
            confidenceScore: 0.75,
          },
          {
            evidenceType: 'LANGUAGE_EVIDENCE',
            evidenceText: eng.reason,
            confidenceScore: eng.confidence,
          },
          {
            evidenceType: 'DEPARTMENT_EVIDENCE',
            evidenceText: `Classified departments: ${(codes.length ? codes : [searchDept.code]).join(', ')}`,
            confidenceScore: 0.7,
          },
          ...(topicMatches.length
            ? [
                {
                  evidenceType: 'TOPIC_EVIDENCE',
                  evidenceText: `Matched ${topicMatches.length} topic(s) by keyword overlap`,
                  confidenceScore: 0.65,
                },
              ]
            : []),
        ],
      },
    },
  });

  void video;
  counters.reviewCount += 1;
  pushOutcome(hit.title || hit.videoId, 'pending_review');
}

async function runClassification(prisma: PrismaClient, opts: FilmmakingAgentOptions): Promise<{
  reviewCount: number;
}> {
  const limit = opts.limit ?? 100;
  const pending = await prisma.filmmakingVideo.findMany({
    where: {
      status: { in: ['DISCOVERED', 'PENDING_REVIEW'] },
      ...(opts.departmentCodes?.length
        ? { departments: { some: { department: { code: { in: opts.departmentCodes } } } } }
        : {}),
    },
    take: limit,
    orderBy: { createdAt: 'desc' },
  });

  const departments = await prisma.filmmakingDepartment.findMany({
    where: { isActive: true },
    include: { topics: { where: { isActive: true } } },
  });
  let reviewCount = 0;

  for (const video of pending) {
    checkStop();
    const blob = `${video.title}\n${video.description ?? ''}\n${video.channelName ?? ''}`;
    const edu = passesEducationalFilter(video.title, video.description ?? '');
    const eng = passesEnglishHeuristic(video.title, video.description ?? '');
    const { codes } = classifyDepartmentCodes(blob, null);
    const matchedDepts = departments.filter((d) => codes.includes(d.code));
    const topicPool = (matchedDepts.length ? matchedDepts : departments).flatMap((d) => d.topics);
    const topicMatches = matchTopicsByKeywordOverlap(blob, topicPool);
    const contentType = inferContentType(blob);

    await prisma.filmmakingVideoDepartment.deleteMany({ where: { videoId: video.id } });
    await prisma.filmmakingVideoTopic.deleteMany({ where: { videoId: video.id } });

    if (matchedDepts.length) {
      await prisma.filmmakingVideoDepartment.createMany({
        data: matchedDepts.map((d) => ({
          videoId: video.id,
          departmentId: d.id,
          confidenceScore: 0.7,
        })),
      });
    }
    if (topicMatches.length) {
      await prisma.filmmakingVideoTopic.createMany({
        data: topicMatches.map((t) => ({
          videoId: video.id,
          topicId: t.topicId,
          confidenceScore: Math.min(0.95, 0.4 + t.score * 0.1),
        })),
      });
    }

    await prisma.filmmakingVideo.update({
      where: { id: video.id },
      data: {
        isEducational: edu.ok,
        contentType,
        languageConfidence: eng.confidence,
        classificationReason: [edu.reason, eng.reason, `Departments: ${codes.join(', ') || 'none'}`].join(
          ' | ',
        ),
        status: 'PENDING_REVIEW',
        lastCheckedAt: new Date(),
      },
    });

    await prisma.filmmakingVideoEvidence.create({
      data: {
        videoId: video.id,
        evidenceType: 'DEPARTMENT_EVIDENCE',
        evidenceText: `Reclassified: ${codes.join(', ') || 'none'}`,
        confidenceScore: 0.7,
      },
    });
    reviewCount += 1;
  }

  return { reviewCount };
}

async function runAvailability(
  prisma: PrismaClient,
  opts: FilmmakingAgentOptions,
): Promise<{ rejectedCount: number; approvedCount: number }> {
  const limit = opts.limit ?? 100;
  const approved = await prisma.filmmakingVideo.findMany({
    where: {
      status: 'APPROVED',
      platform: 'YOUTUBE',
      ...(opts.departmentCodes?.length
        ? { departments: { some: { department: { code: { in: opts.departmentCodes } } } } }
        : {}),
    },
    take: limit,
    select: { id: true, externalVideoId: true },
  });

  let unavailable = 0;
  let stillOk = 0;
  const metas = await fetchFilmmakingYoutubeVideos(approved.map((v) => v.externalVideoId));
  const byId = new Map(metas.map((m) => [m.videoId, m]));

  for (const video of approved) {
    checkStop();
    const meta = byId.get(video.externalVideoId);
    if (!meta?.checked) continue;
    if (!meta.available) {
      await prisma.filmmakingVideo.update({
        where: { id: video.id },
        data: {
          status: 'UNAVAILABLE',
          lastCheckedAt: new Date(),
        },
      });
      await prisma.filmmakingVideoEvidence.create({
        data: {
          videoId: video.id,
          evidenceType: 'SOURCE_METADATA',
          evidenceText: 'YouTube videos.list: video unavailable or removed',
          confidenceScore: 1,
        },
      });
      unavailable += 1;
    } else {
      await prisma.filmmakingVideo.update({
        where: { id: video.id },
        data: {
          lastCheckedAt: new Date(),
          title: meta.title || undefined,
          description: meta.description || undefined,
          durationSeconds: meta.durationSeconds ?? undefined,
          thumbnailUrl: meta.thumbnailUrl ?? undefined,
          channelName: meta.channelTitle ?? undefined,
          channelId: meta.channelId ?? undefined,
        },
      });
      stillOk += 1;
    }
  }

  return { rejectedCount: unavailable, approvedCount: stillOk };
}

async function runRevalidate(
  prisma: PrismaClient,
  opts: FilmmakingAgentOptions,
): Promise<{ approvedCount: number; reviewCount: number }> {
  const limit = opts.limit ?? 50;
  const unavailable = await prisma.filmmakingVideo.findMany({
    where: {
      status: 'UNAVAILABLE',
      platform: 'YOUTUBE',
    },
    take: limit,
    select: { id: true, externalVideoId: true },
  });

  let restored = 0;
  let checked = 0;
  const metas = await fetchFilmmakingYoutubeVideos(unavailable.map((v) => v.externalVideoId));
  const byId = new Map(metas.map((m) => [m.videoId, m]));

  for (const video of unavailable) {
    checkStop();
    checked += 1;
    const meta = byId.get(video.externalVideoId);
    if (meta?.available) {
      await prisma.filmmakingVideo.update({
        where: { id: video.id },
        data: {
          status: 'APPROVED',
          lastCheckedAt: new Date(),
          title: meta.title || undefined,
          description: meta.description || undefined,
          durationSeconds: meta.durationSeconds ?? undefined,
          thumbnailUrl: meta.thumbnailUrl ?? undefined,
        },
      });
      await prisma.filmmakingVideoEvidence.create({
        data: {
          videoId: video.id,
          evidenceType: 'SOURCE_METADATA',
          evidenceText: 'Revalidate: video available again; restored to APPROVED',
          confidenceScore: 1,
        },
      });
      restored += 1;
    } else {
      await prisma.filmmakingVideo.update({
        where: { id: video.id },
        data: { lastCheckedAt: new Date() },
      });
    }
  }

  // Also refresh metadata for a sample of APPROVED
  const avail = await runAvailability(prisma, { ...opts, action: 'availability', limit: Math.min(limit, 30) });
  return {
    approvedCount: restored + avail.approvedCount,
    reviewCount: checked,
  };
}

export async function runFilmmakingAgent(
  options: FilmmakingAgentOptions,
): Promise<FilmmakingAgentResult> {
  if (lockHeld) throw busyError();

  // Fail closed before taking the in-process lock.
  await assertAgentExecutionAllowed(options.prisma, AGENT_IDS.FILMMAKING, {
    triggerType: 'manual',
  });

  // Re-check immediately before mutating lock state (disable race).
  await assertAgentExecutionAllowed(options.prisma, AGENT_IDS.FILMMAKING, {
    triggerType: 'manual',
    recordSkip: false,
  });

  lockHeld = true;
  stopRequested = false;
  const { prisma, action } = options;
  resetProgress(action);

  const run = await prisma.filmmakingAgentRun.create({
    data: {
      status: 'RUNNING',
      runType: action,
      configJson: {
        action,
        language: options.language ?? 'ENGLISH',
        departmentCodes: options.departmentCodes ?? null,
        trustedSourcesOnly: Boolean(options.trustedSourcesOnly),
        publishedAfter: options.publishedAfter ?? null,
        limit: options.limit ?? null,
      },
    },
  });
  activeRunId = run.id;
  progressPhase = action;
  progressCurrent = `Starting ${action}…`;

  const counters = {
    queryCount: 0,
    discoveredCount: 0,
    educationalCount: 0,
    duplicateCount: 0,
    reviewCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
  };

  try {
    if (action === 'discovery') {
      await runDiscovery(prisma, options, counters);
    } else if (action === 'classification') {
      progressPhase = 'classification';
      const r = await runClassification(prisma, options);
      counters.reviewCount = r.reviewCount;
    } else if (action === 'availability') {
      progressPhase = 'availability';
      const r = await runAvailability(prisma, options);
      counters.rejectedCount = r.rejectedCount;
      counters.approvedCount = r.approvedCount;
    } else if (action === 'revalidate') {
      progressPhase = 'revalidate';
      const r = await runRevalidate(prisma, options);
      counters.approvedCount = r.approvedCount;
      counters.reviewCount = r.reviewCount;
    } else {
      throw new Error(`Unknown filmmaking agent action: ${action}`);
    }

    const cancelled = stopRequested;
    syncCounters(counters);
    progressStatus = cancelled ? 'stopped' : 'completed';
    progressPhase = cancelled ? 'stopped' : 'done';
    progressCurrent = cancelled ? 'Stopped by admin' : 'Run finished';
    progressError = cancelled ? 'Stopped by admin' : null;

    await prisma.filmmakingAgentRun.update({
      where: { id: run.id },
      data: {
        status: cancelled ? 'CANCELLED' : 'COMPLETED',
        completedAt: new Date(),
        queryCount: counters.queryCount,
        discoveredCount: counters.discoveredCount,
        educationalCount: counters.educationalCount,
        duplicateCount: counters.duplicateCount,
        reviewCount: counters.reviewCount,
        approvedCount: counters.approvedCount,
        rejectedCount: counters.rejectedCount,
        errorMessage: cancelled ? 'Stopped by admin' : null,
      },
    });

    return {
      runId: run.id,
      status: cancelled ? 'CANCELLED' : 'COMPLETED',
      ...counters,
      errorMessage: cancelled ? 'Stopped by admin' : undefined,
    };
  } catch (err) {
    const code = (err as { code?: string }).code;
    const message = err instanceof Error ? err.message : String(err);
    const cancelled = code === 'FILMMAKING_AGENT_STOPPED' || stopRequested;

    syncCounters(counters);
    progressStatus = cancelled ? 'stopped' : 'failed';
    progressPhase = cancelled ? 'stopped' : 'failed';
    progressCurrent = message;
    progressError = message;

    await prisma.filmmakingAgentRun.update({
      where: { id: run.id },
      data: {
        status: cancelled ? 'CANCELLED' : 'FAILED',
        completedAt: new Date(),
        queryCount: counters.queryCount,
        discoveredCount: counters.discoveredCount,
        educationalCount: counters.educationalCount,
        duplicateCount: counters.duplicateCount,
        reviewCount: counters.reviewCount,
        approvedCount: counters.approvedCount,
        rejectedCount: counters.rejectedCount,
        errorMessage: message,
      },
    });

    if (cancelled) {
      return {
        runId: run.id,
        status: 'CANCELLED',
        ...counters,
        errorMessage: message,
      };
    }

    return {
      runId: run.id,
      status: 'FAILED',
      ...counters,
      errorMessage: message,
    };
  } finally {
    lockHeld = false;
    activeRunId = null;
    stopRequested = false;
  }
}

import { randomUUID } from 'node:crypto';
import type { NewsAgentRunStatus, NewsAgentTriggerType, PrismaClient } from '@prisma/client';
import { newsAgentLog } from './newsAgentLog.js';
import {
  acquireNewsAgentLock,
  isNewsAgentProcessLockHeld,
  getNewsAgentProcessLockRunId,
  releaseNewsAgentLock,
} from './newsAgentLock.js';
import { runNewsAgent, type NewsAgentOptions, type NewsAgentStats } from './newsRunner.js';
import { AGENT_IDS } from './agentRegistry.js';
import {
  AGENT_DISABLED_REASON,
  checkAgentExecutionAllowed,
  recordAgentExecutionSkip,
} from './agentExecutionGuard.js';

export type NewsAgentSourceResult = {
  sourceName: string;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  startedAt: string;
  completedAt?: string;
  itemsFetched: number;
  itemsProcessed: number;
  errorMessage?: string;
};

export type NewsAgentConfig = {
  enabled: boolean;
  runOnStart: boolean;
  intervalMinutes: number | null;
  configError: string | null;
};

export type ExecuteNewsAgentResult = {
  runId: string;
  status: NewsAgentRunStatus;
  skipped: boolean;
  stats?: NewsAgentStats;
};

export type NewsAgentStatusPayload = {
  enabled: boolean;
  running: boolean;
  intervalMinutes: number | null;
  lastRunStatus: NewsAgentRunStatus | null;
  lastRunAt: string | null;
  lastRunCompletedAt: string | null;
  nextRunAt: string | null;
  activeRunId: string | null;
  configError: string | null;
  summary: {
    sourcesAttempted: number;
    sourcesSucceeded: number;
    sourcesFailed: number;
    itemsDiscovered: number;
    itemsProcessed: number;
    newArticles: number;
    newEvents: number;
    updatedEvents: number;
    newConfirmations: number;
    duplicates: number;
    rejected: number;
    moviesDiscovered: number;
    moviesCreated: number;
    moviesEnriched: number;
    fieldsChanged: number;
    moviesSkipped: number;
    peopleLinked: number;
    peopleSkipped: number;
    conflictsDetected: number;
    updatesProposed: number;
    notificationsCreated: number;
    notificationsSkipped: number;
    notificationsFailed: number;
  } | null;
  recentRuns: Array<{
    runId: string;
    triggerType: NewsAgentTriggerType;
    status: NewsAgentRunStatus;
    startedAt: string;
    completedAt: string | null;
    durationMs: number | null;
    sourcesSucceeded: number;
    sourcesFailed: number;
    newArticles: number;
    duplicates: number;
    moviesCreated: number;
    moviesEnriched: number;
    moviesSkipped: number;
    notificationsCreated: number;
    errorSummary: string | null;
  }>;
};

let scheduled = false;
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let nextRunAt: Date | null = null;
let lastConfig: NewsAgentConfig | null = null;

/** Injectable clock for tests (SC-002). */
let nowFn: () => number = () => Date.now();
let setIntervalFn: typeof setInterval = setInterval;
let clearIntervalFn: typeof clearInterval = clearInterval;

export function setNewsAgentSchedulerClockForTests(opts: {
  now?: () => number;
  setInterval?: typeof setInterval;
  clearInterval?: typeof clearInterval;
}): void {
  if (opts.now) nowFn = opts.now;
  if (opts.setInterval) setIntervalFn = opts.setInterval;
  if (opts.clearInterval) clearIntervalFn = opts.clearInterval;
}

export function resetNewsAgentSchedulerForTests(): void {
  if (intervalHandle) clearIntervalFn(intervalHandle);
  intervalHandle = null;
  scheduled = false;
  nextRunAt = null;
  lastConfig = null;
  nowFn = () => Date.now();
  setIntervalFn = setInterval;
  clearIntervalFn = clearInterval;
}

export function parseNewsAgentConfig(
  env: NodeJS.ProcessEnv = process.env,
): NewsAgentConfig {
  const enabledRaw = (env.NEWS_AGENT_ENABLED ?? 'false').toLowerCase();
  const enabled = enabledRaw === 'true' || enabledRaw === '1';
  const runOnStartRaw = (env.NEWS_AGENT_RUN_ON_START ?? 'false').toLowerCase();
  const runOnStart = runOnStartRaw === 'true' || runOnStartRaw === '1';

  const rawInterval = env.NEWS_AGENT_INTERVAL_MINUTES;
  if (!enabled) {
    return { enabled: false, runOnStart, intervalMinutes: null, configError: null };
  }

  if (rawInterval == null || String(rawInterval).trim() === '') {
    const configError = 'NEWS_AGENT_INTERVAL_MINUTES is missing; news agent disabled';
    newsAgentLog('CONFIG_INVALID', { error: configError });
    return { enabled: false, runOnStart, intervalMinutes: null, configError };
  }

  const intervalMinutes = Number(rawInterval);
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1) {
    const configError = `NEWS_AGENT_INTERVAL_MINUTES=${rawInterval} is invalid; must be a positive integer; news agent disabled`;
    newsAgentLog('CONFIG_INVALID', { error: configError });
    return { enabled: false, runOnStart, intervalMinutes: null, configError };
  }

  return { enabled: true, runOnStart, intervalMinutes, configError: null };
}

export function mapStatsToRunCounters(stats: NewsAgentStats, sourceResults: NewsAgentSourceResult[]) {
  const sourcesSucceeded = sourceResults.filter((s) => s.status === 'SUCCESS').length;
  const sourcesFailed = sourceResults.filter((s) => s.status === 'FAILED').length;
  const c = stats.catalogue;
  return {
    sourcesAttempted: stats.sourcesCollected || sourceResults.length,
    sourcesSucceeded,
    sourcesFailed,
    itemsDiscovered: stats.fetched,
    itemsProcessed: stats.extracted,
    newArticles: stats.created,
    newEvents: 0,
    updatedEvents: 0,
    newConfirmations: 0,
    duplicates: stats.duplicates,
    rejected: stats.rejectedSource,
    moviesDiscovered: c?.moviesDiscovered ?? 0,
    moviesCreated: c?.moviesCreated ?? 0,
    moviesEnriched: c?.moviesEnriched ?? 0,
    fieldsChanged: c?.fieldsChanged ?? 0,
    moviesSkipped: c?.moviesSkipped ?? 0,
    peopleLinked: c?.peopleLinked ?? 0,
    peopleSkipped: c?.peopleSkipped ?? 0,
    conflictsDetected: c?.conflictsDetected ?? 0,
    updatesProposed: c?.updatesProposed ?? 0,
    notificationsCreated: stats.notifications?.notificationsCreated ?? 0,
    notificationsSkipped: stats.notifications?.notificationsSkipped ?? 0,
    notificationsFailed: stats.notifications?.notificationsFailed ?? 0,
  };
}

export function deriveRunStatus(
  sourceResults: NewsAgentSourceResult[],
  fatalError?: string | null,
): NewsAgentRunStatus {
  if (fatalError) return 'FAILED';
  const attempted = sourceResults.filter((s) => s.status !== 'SKIPPED');
  if (attempted.length === 0) return 'SUCCESS';
  const failed = attempted.filter((s) => s.status === 'FAILED').length;
  const succeeded = attempted.filter((s) => s.status === 'SUCCESS').length;
  if (failed === 0) return 'SUCCESS';
  if (succeeded === 0) return 'FAILED';
  return 'PARTIAL_SUCCESS';
}

/**
 * Build per-source rows from aggregate NewsAgentStats.
 * When some feeds succeed and errors exist, mark one source FAILED so status can be PARTIAL_SUCCESS.
 */
export function buildSourceResults(stats: NewsAgentStats): NewsAgentSourceResult[] {
  const startedAt = new Date(nowFn()).toISOString();
  const completedAt = startedAt;
  if (stats.sourcesCollected === 0) return [];

  if (stats.fetched === 0 && stats.errors.length > 0) {
    return [
      {
        sourceName: 'news-feeds',
        status: 'FAILED',
        startedAt,
        completedAt,
        itemsFetched: 0,
        itemsProcessed: 0,
        errorMessage: stats.errors.slice(0, 5).join('; ').slice(0, 500),
      },
    ];
  }

  const n = stats.sourcesCollected;
  const results: NewsAgentSourceResult[] = [];
  for (let i = 0; i < n; i += 1) {
    results.push({
      sourceName: `feed-${i + 1}`,
      status: 'SUCCESS',
      startedAt,
      completedAt,
      itemsFetched: i === 0 ? stats.fetched : 0,
      itemsProcessed: i === 0 ? stats.extracted : 0,
    });
  }

  if (stats.errors.length > 0 && results.length > 0) {
    const last = results[results.length - 1]!;
    results[results.length - 1] = {
      ...last,
      status: 'FAILED',
      errorMessage: stats.errors.slice(0, 5).join('; ').slice(0, 500),
    };
  }

  return results;
}

export async function persistSkippedRun(
  prisma: PrismaClient,
  triggerType: NewsAgentTriggerType,
  reason = 'Skipped: another news agent run holds the lock',
): Promise<string> {
  const startedAt = new Date(nowFn());
  const run = await prisma.newsAgentRun.create({
    data: {
      triggerType,
      status: 'SKIPPED',
      startedAt,
      completedAt: startedAt,
      durationMs: 0,
      sourceResults: [],
      errorSummary: reason,
    },
  });
  newsAgentLog('RUN_SKIPPED', { runId: run.id, trigger: triggerType, reason });
  return run.id;
}

export async function executeNewsAgentRun(
  prisma: PrismaClient,
  triggerType: NewsAgentTriggerType,
  opts: NewsAgentOptions = {},
): Promise<ExecuteNewsAgentResult> {
  // Early reject before lock — still fail-closed; authoritative re-check after lock.
  const early = await checkAgentExecutionAllowed(prisma, AGENT_IDS.NEWS, {
    triggerType,
    recordSkip: true,
  });
  if (!early.allowed) {
    const skippedId = await persistSkippedRun(
      prisma,
      triggerType,
      early.reason === AGENT_DISABLED_REASON
        ? AGENT_DISABLED_REASON
        : `Skipped: ${early.reason}`,
    );
    return { runId: skippedId, status: 'SKIPPED', skipped: true };
  }

  const runId = randomUUID();
  const lock = await acquireNewsAgentLock(prisma, runId);

  if (!lock.ok) {
    const skippedId = await persistSkippedRun(prisma, triggerType);
    return { runId: skippedId, status: 'SKIPPED', skipped: true };
  }

  // Re-check after lock: admin may have disabled while we waited / raced.
  const late = await checkAgentExecutionAllowed(prisma, AGENT_IDS.NEWS, {
    triggerType,
    recordSkip: false,
    executionId: runId,
  });
  if (!late.allowed) {
    await releaseNewsAgentLock(prisma, runId);
    try {
      await recordAgentExecutionSkip(prisma, {
        agentId: AGENT_IDS.NEWS,
        triggerType,
        reason: late.reason,
        executionId: runId,
      });
    } catch {
      /* best-effort */
    }
    const skippedId = await persistSkippedRun(
      prisma,
      triggerType,
      late.reason === AGENT_DISABLED_REASON
        ? AGENT_DISABLED_REASON
        : `Skipped: ${late.reason}`,
    );
    return { runId: skippedId, status: 'SKIPPED', skipped: true };
  }

  const startedAt = new Date(nowFn());
  await prisma.newsAgentRun.create({
    data: {
      id: runId,
      triggerType,
      status: 'RUNNING',
      startedAt,
    },
  });
  newsAgentLog('RUN_STARTED', { runId, trigger: triggerType });

  let status: NewsAgentRunStatus = 'FAILED';
  let stats: NewsAgentStats | undefined;
  let errorSummary: string | null = null;
  let sourceResults: NewsAgentSourceResult[] = [];

  try {
    const result = await runNewsAgent(prisma, opts);
    stats = result.stats;
    sourceResults = buildSourceResults(stats);
    for (const sr of sourceResults) {
      if (sr.status === 'SUCCESS') {
        newsAgentLog('SOURCE_COMPLETED', {
          runId,
          source: sr.sourceName,
          status: sr.status,
          fetched: sr.itemsFetched,
        });
      } else {
        newsAgentLog('SOURCE_FAILED', {
          runId,
          source: sr.sourceName,
          error: sr.errorMessage ?? 'failed',
        });
      }
    }
    status = deriveRunStatus(sourceResults, null);
    if (stats.errors.length && status === 'SUCCESS' && sourceResults.some((s) => s.status === 'FAILED')) {
      status = deriveRunStatus(sourceResults);
    }
    // Item-level errors with successful feeds → still SUCCESS unless a source marked FAILED
    errorSummary =
      stats.errors.length > 0 ? stats.errors.slice(0, 10).join('; ').slice(0, 2000) : null;
  } catch (e) {
    errorSummary = e instanceof Error ? e.message.slice(0, 2000) : String(e).slice(0, 2000);
    status = 'FAILED';
    newsAgentLog('RUN_COMPLETED', { runId, status, error: errorSummary });
  } finally {
    const completedAt = new Date(nowFn());
    const durationMs = Math.max(0, completedAt.getTime() - startedAt.getTime());
    const counters = stats
      ? mapStatsToRunCounters(stats, sourceResults)
      : {
          sourcesAttempted: 0,
          sourcesSucceeded: 0,
          sourcesFailed: 0,
          itemsDiscovered: 0,
          itemsProcessed: 0,
          newArticles: 0,
          newEvents: 0,
          updatedEvents: 0,
          newConfirmations: 0,
          duplicates: 0,
          rejected: 0,
          moviesDiscovered: 0,
          moviesCreated: 0,
          moviesEnriched: 0,
          fieldsChanged: 0,
          moviesSkipped: 0,
          peopleLinked: 0,
          peopleSkipped: 0,
          conflictsDetected: 0,
          updatesProposed: 0,
          notificationsCreated: 0,
          notificationsSkipped: 0,
          notificationsFailed: 0,
        };

    try {
      await prisma.newsAgentRun.update({
        where: { id: runId },
        data: {
          status,
          completedAt,
          durationMs,
          ...counters,
          errorSummary,
          sourceResults: sourceResults as object[],
        },
      });
    } catch (finalizeErr) {
      newsAgentLog('RUN_COMPLETED', {
        runId,
        status: 'FAILED',
        error: finalizeErr instanceof Error ? finalizeErr.message : String(finalizeErr),
      });
    }

    await releaseNewsAgentLock(prisma, runId);

    newsAgentLog('RUN_COMPLETED', {
      runId,
      status,
      durationMs,
      discovered: counters.itemsDiscovered,
      newArticles: counters.newArticles,
      duplicates: counters.duplicates,
      rejected: counters.rejected,
    });
  }

  return { runId, status, skipped: false, stats };
}

export function getNewsAgentSchedulerSnapshot(): {
  scheduled: boolean;
  nextRunAt: string | null;
  config: NewsAgentConfig | null;
  running: boolean;
  activeRunId: string | null;
} {
  return {
    scheduled,
    nextRunAt: nextRunAt?.toISOString() ?? null,
    config: lastConfig,
    running: isNewsAgentProcessLockHeld(),
    activeRunId: getNewsAgentProcessLockRunId(),
  };
}

export async function getNewsAgentStatus(
  prisma: PrismaClient,
  opts?: { limit?: number },
): Promise<NewsAgentStatusPayload> {
  const config = lastConfig ?? parseNewsAgentConfig();
  const limitRaw = opts?.limit ?? 25;
  const limit = Math.min(50, Math.max(1, Number.isFinite(limitRaw) ? Math.trunc(limitRaw) : 25));

  const recent = await prisma.newsAgentRun.findMany({
    orderBy: { startedAt: 'desc' },
    take: limit,
  });

  const last = recent[0] ?? null;
  const lastTerminal =
    recent.find((r) => r.status !== 'RUNNING') ??
    (last && last.status !== 'RUNNING' ? last : null);

  const summarySource = lastTerminal;
  return {
    enabled: config.enabled,
    running: isNewsAgentProcessLockHeld(),
    intervalMinutes: config.intervalMinutes,
    lastRunStatus: last?.status ?? null,
    lastRunAt: last?.startedAt?.toISOString() ?? null,
    lastRunCompletedAt: last?.completedAt?.toISOString() ?? null,
    nextRunAt: config.enabled ? nextRunAt?.toISOString() ?? null : null,
    activeRunId: getNewsAgentProcessLockRunId(),
    configError: config.configError,
    summary: summarySource
      ? {
          sourcesAttempted: summarySource.sourcesAttempted,
          sourcesSucceeded: summarySource.sourcesSucceeded,
          sourcesFailed: summarySource.sourcesFailed,
          itemsDiscovered: summarySource.itemsDiscovered,
          itemsProcessed: summarySource.itemsProcessed,
          newArticles: summarySource.newArticles,
          newEvents: summarySource.newEvents,
          updatedEvents: summarySource.updatedEvents,
          newConfirmations: summarySource.newConfirmations,
          duplicates: summarySource.duplicates,
          rejected: summarySource.rejected,
          moviesDiscovered: summarySource.moviesDiscovered ?? 0,
          moviesCreated: summarySource.moviesCreated ?? 0,
          moviesEnriched: summarySource.moviesEnriched ?? 0,
          fieldsChanged: summarySource.fieldsChanged ?? 0,
          moviesSkipped: summarySource.moviesSkipped ?? 0,
          peopleLinked: summarySource.peopleLinked ?? 0,
          peopleSkipped: summarySource.peopleSkipped ?? 0,
          conflictsDetected: summarySource.conflictsDetected ?? 0,
          updatesProposed: summarySource.updatesProposed ?? 0,
          notificationsCreated: summarySource.notificationsCreated ?? 0,
          notificationsSkipped: summarySource.notificationsSkipped ?? 0,
          notificationsFailed: summarySource.notificationsFailed ?? 0,
        }
      : null,
    recentRuns: recent.map((r) => ({
      runId: r.id,
      triggerType: r.triggerType,
      status: r.status,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
      durationMs: r.durationMs,
      sourcesSucceeded: r.sourcesSucceeded,
      sourcesFailed: r.sourcesFailed,
      newArticles: r.newArticles,
      duplicates: r.duplicates,
      moviesCreated: r.moviesCreated ?? 0,
      moviesEnriched: r.moviesEnriched ?? 0,
      moviesSkipped: r.moviesSkipped ?? 0,
      notificationsCreated: r.notificationsCreated ?? 0,
      errorSummary: r.errorSummary,
    })),
  };
}

export function scheduleNewsAgentRuns(
  prisma: PrismaClient,
  env: NodeJS.ProcessEnv = process.env,
): NewsAgentConfig {
  const config = parseNewsAgentConfig(env);
  lastConfig = config;

  if (!config.enabled || config.intervalMinutes == null) {
    return config;
  }

  if (scheduled) {
    newsAgentLog('SCHEDULER_STARTED', {
      note: 'already-registered',
      intervalMinutes: config.intervalMinutes,
    });
    return config;
  }

  scheduled = true;
  const intervalMs = config.intervalMinutes * 60_000;
  nextRunAt = new Date(nowFn() + intervalMs);

  newsAgentLog('SCHEDULER_STARTED', { intervalMinutes: config.intervalMinutes });

  const tick = async (trigger: NewsAgentTriggerType) => {
    try {
      await executeNewsAgentRun(prisma, trigger);
    } catch (e) {
      newsAgentLog('RUN_COMPLETED', {
        status: 'FAILED',
        error: e instanceof Error ? e.message : String(e),
      });
    } finally {
      nextRunAt = new Date(nowFn() + intervalMs);
    }
  };

  intervalHandle = setIntervalFn(() => {
    void tick('SCHEDULED');
  }, intervalMs);

  if (config.runOnStart) {
    void tick('STARTUP');
  }

  return config;
}

export class NewsAgentBusyError extends Error {
  readonly code = 'NEWS_AGENT_BUSY';
  constructor(runId: string) {
    super(`News agent is already running; skipped as ${runId}`);
    this.name = 'NewsAgentBusyError';
  }
}

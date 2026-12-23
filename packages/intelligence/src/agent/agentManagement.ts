import type { PrismaClient } from '@prisma/client';
import {
  getManagedAgent,
  isManagedAgentId,
  listManagedAgents,
  type AgentCategory,
  type AgentTriggerType,
  type ManagedAgentDefinition,
} from './agentRegistry.js';
import {
  AGENT_DISABLED_REASON,
  ensureAgentConfigurations,
} from './agentExecutionGuard.js';
import {
  getNewsAgentSchedulerSnapshot,
  getNewsAgentStatus,
} from './newsScheduler.js';
import { getFilmmakingAgentStatus } from './filmmakingRunner.js';

export type AgentConfigStatus = 'enabled' | 'disabled';

export type AgentRuntimeStatus =
  | 'idle'
  | 'running'
  | 'queued'
  | 'succeeded'
  | 'failed'
  | 'skipped'
  | 'stopping'
  | 'unknown';

export type ManagedAgentStatus = {
  agentId: string;
  name: string;
  description: string;
  category: AgentCategory;
  triggerType: AgentTriggerType;
  enabled: boolean;
  configStatus: AgentConfigStatus;
  executionStatus: AgentRuntimeStatus;
  lastRunAt: string | null;
  lastCompletedAt: string | null;
  nextRunAt: string | null;
  lastResult: string | null;
  lastError: string | null;
  activeRunId: string | null;
  updatedAt: string | null;
  updatedById: string | null;
};

export type AgentExecutionHistoryItem = {
  id: string;
  agentId: string;
  source: 'agent_run' | 'news_agent_run' | 'filmmaking_agent_run' | 'execution_event';
  triggerType: string | null;
  status: string;
  startedAt: string;
  completedAt: string | null;
  skipReason: string | null;
  errorSummary: string | null;
};

export type SetAgentEnabledResult = {
  agentId: string;
  enabled: boolean;
  previousEnabled: boolean;
  updatedAt: string;
  updatedById: string | null;
  unchanged: boolean;
};

function defToBase(def: ManagedAgentDefinition) {
  return {
    agentId: def.agentId,
    name: def.name,
    description: def.description,
    category: def.category,
    triggerType: def.triggerType,
  };
}

async function latestExecutionEvent(prisma: PrismaClient, agentId: string) {
  return prisma.agentExecutionEvent.findFirst({
    where: { agentId },
    orderBy: { startedAt: 'desc' },
  });
}

async function statusForCinemaMonthly(prisma: PrismaClient): Promise<Partial<ManagedAgentStatus>> {
  const last = await prisma.agentRun.findFirst({
    where: {
      runType: { in: ['MONTHLY_FILM_INTELLIGENCE_RUN', 'RUN_CURRENT_MONTH'] },
    },
    orderBy: { startedAt: 'desc' },
  });
  const skip = await latestExecutionEvent(prisma, 'cinema-intelligence-monthly');
  const running = last?.status === 'RUNNING';
  let executionStatus: AgentRuntimeStatus = 'idle';
  let lastResult: string | null = null;
  let lastError: string | null = null;
  let lastRunAt: string | null = null;
  let lastCompletedAt: string | null = null;

  if (running) {
    executionStatus = 'running';
    lastRunAt = last.startedAt.toISOString();
    lastResult = 'RUNNING';
  } else if (last) {
    lastRunAt = last.startedAt.toISOString();
    lastCompletedAt = last.completedAt?.toISOString() ?? null;
    lastResult = last.status;
    if (last.status === 'FAILED') {
      executionStatus = 'failed';
      const errors = last.errors as unknown;
      lastError =
        Array.isArray(errors) && errors[0]
          ? String((errors[0] as { message?: string }).message ?? errors[0])
          : 'FAILED';
    } else if (last.status === 'COMPLETED' || last.status === 'PARTIAL') {
      executionStatus = 'succeeded';
    }
  }

  if (
    skip &&
    skip.skipReason === AGENT_DISABLED_REASON &&
    (!last || skip.startedAt >= last.startedAt)
  ) {
    executionStatus = 'skipped';
    lastResult = 'SKIPPED';
    lastError = skip.errorSummary ?? AGENT_DISABLED_REASON;
    lastRunAt = skip.startedAt.toISOString();
    lastCompletedAt = skip.completedAt?.toISOString() ?? null;
  }

  return {
    executionStatus,
    lastRunAt,
    lastCompletedAt,
    nextRunAt: null,
    lastResult,
    lastError,
    activeRunId: running ? last!.id : null,
  };
}

async function statusForCinemaDaily(prisma: PrismaClient): Promise<Partial<ManagedAgentStatus>> {
  const last = await prisma.agentRun.findFirst({
    where: {
      runType: {
        in: [
          'DAILY_RELEASE_DISCOVERY',
          'DAILY_RELEASE_VERIFICATION',
          'DAILY_THEATRE_VERIFICATION',
          'DAILY_RECONCILIATION',
        ],
      },
    },
    orderBy: { startedAt: 'desc' },
  });
  const skip = await latestExecutionEvent(prisma, 'cinema-intelligence-daily');
  const running = last?.status === 'RUNNING';
  let executionStatus: AgentRuntimeStatus = 'idle';
  let lastResult: string | null = null;
  let lastError: string | null = null;

  if (running) {
    executionStatus = 'running';
    lastResult = 'RUNNING';
  } else if (last) {
    lastResult = last.status;
    if (last.status === 'FAILED') {
      executionStatus = 'failed';
      lastError = 'FAILED';
    } else if (last.status === 'COMPLETED' || last.status === 'PARTIAL') {
      executionStatus = 'succeeded';
    }
  }

  if (
    skip &&
    skip.skipReason === AGENT_DISABLED_REASON &&
    (!last || skip.startedAt >= last.startedAt)
  ) {
    executionStatus = 'skipped';
    lastResult = 'SKIPPED';
    lastError = skip.errorSummary ?? AGENT_DISABLED_REASON;
  }

  return {
    executionStatus,
    lastRunAt: last?.startedAt.toISOString() ?? skip?.startedAt.toISOString() ?? null,
    lastCompletedAt:
      last?.completedAt?.toISOString() ?? skip?.completedAt?.toISOString() ?? null,
    nextRunAt: null,
    lastResult,
    lastError,
    activeRunId: running ? last!.id : null,
  };
}

async function statusForNews(prisma: PrismaClient): Promise<Partial<ManagedAgentStatus>> {
  const snap = getNewsAgentSchedulerSnapshot();
  const status = await getNewsAgentStatus(prisma, { limit: 5 });
  let executionStatus: AgentRuntimeStatus = 'idle';
  if (status.running) executionStatus = 'running';
  else if (status.lastRunStatus === 'SKIPPED') executionStatus = 'skipped';
  else if (status.lastRunStatus === 'FAILED') executionStatus = 'failed';
  else if (
    status.lastRunStatus === 'SUCCESS' ||
    status.lastRunStatus === 'PARTIAL_SUCCESS'
  ) {
    executionStatus = 'succeeded';
  }

  return {
    executionStatus,
    lastRunAt: status.lastRunAt,
    lastCompletedAt: status.lastRunCompletedAt,
    nextRunAt: status.nextRunAt ?? snap.nextRunAt,
    lastResult: status.lastRunStatus,
    lastError: status.summary
      ? null
      : status.recentRuns[0]?.errorSummary ?? status.configError,
    activeRunId: status.activeRunId,
  };
}

async function statusForFilmmaking(prisma: PrismaClient): Promise<Partial<ManagedAgentStatus>> {
  const live = getFilmmakingAgentStatus();
  const last = await prisma.filmmakingAgentRun.findFirst({
    orderBy: { startedAt: 'desc' },
  });
  const skip = await latestExecutionEvent(prisma, 'filmmaking-agent');

  let executionStatus: AgentRuntimeStatus = 'idle';
  if (live.running) {
    executionStatus = live.stopRequested ? 'stopping' : 'running';
  } else if (last?.status === 'FAILED') {
    executionStatus = 'failed';
  } else if (last?.status === 'CANCELLED') {
    executionStatus = 'skipped';
  } else if (last?.status === 'COMPLETED') {
    executionStatus = 'succeeded';
  }

  if (
    !live.running &&
    skip &&
    skip.skipReason === AGENT_DISABLED_REASON &&
    (!last || skip.startedAt >= last.startedAt)
  ) {
    executionStatus = 'skipped';
  }

  return {
    executionStatus,
    lastRunAt: last?.startedAt.toISOString() ?? skip?.startedAt.toISOString() ?? null,
    lastCompletedAt:
      last?.completedAt?.toISOString() ?? skip?.completedAt?.toISOString() ?? null,
    nextRunAt: null,
    lastResult: live.running ? 'RUNNING' : (last?.status ?? skip?.status ?? null),
    lastError: last?.errorMessage ?? skip?.errorSummary ?? null,
    activeRunId: live.activeRunId ?? (last?.status === 'RUNNING' ? last.id : null),
  };
}

async function statusForFullMovie(prisma: PrismaClient): Promise<Partial<ManagedAgentStatus>> {
  const skip = await latestExecutionEvent(prisma, 'full-movie-agent');
  return {
    executionStatus: skip?.skipReason === AGENT_DISABLED_REASON ? 'skipped' : 'idle',
    lastRunAt: skip?.startedAt.toISOString() ?? null,
    lastCompletedAt: skip?.completedAt?.toISOString() ?? null,
    nextRunAt: null,
    lastResult: skip?.status ?? null,
    lastError: skip?.errorSummary ?? null,
    activeRunId: null,
  };
}

async function statusForSocial(
  prisma: PrismaClient,
  agentId: string,
): Promise<Partial<ManagedAgentStatus>> {
  const skip = await latestExecutionEvent(prisma, agentId);
  const runType =
    agentId === 'social-health' ? ('SOCIAL_ACCOUNT_HEALTH' as const) : ('SOCIAL_DISCOVERY' as const);
  const lastRun = await prisma.agentRun.findFirst({
    where: { runType },
    orderBy: { startedAt: 'desc' },
  });

  // Social ops may not always write AgentRun — fall back to execution events.
  return {
    executionStatus:
      skip?.skipReason === AGENT_DISABLED_REASON &&
      (!lastRun || skip.startedAt >= lastRun.startedAt)
        ? 'skipped'
        : lastRun?.status === 'RUNNING'
          ? 'running'
          : lastRun?.status === 'FAILED'
            ? 'failed'
            : lastRun
              ? 'succeeded'
              : 'idle',
    lastRunAt: lastRun?.startedAt.toISOString() ?? skip?.startedAt.toISOString() ?? null,
    lastCompletedAt:
      lastRun?.completedAt?.toISOString() ?? skip?.completedAt?.toISOString() ?? null,
    nextRunAt: null,
    lastResult: lastRun?.status ?? skip?.status ?? null,
    lastError: skip?.errorSummary ?? null,
    activeRunId: lastRun?.status === 'RUNNING' ? lastRun.id : null,
  };
}

async function statusForYoutubeScraper(
  prisma: PrismaClient,
): Promise<Partial<ManagedAgentStatus>> {
  const skip = await latestExecutionEvent(prisma, 'youtube-url-scraper');
  return {
    executionStatus: skip?.skipReason === AGENT_DISABLED_REASON ? 'skipped' : 'idle',
    lastRunAt: skip?.startedAt.toISOString() ?? null,
    lastCompletedAt: skip?.completedAt?.toISOString() ?? null,
    nextRunAt: null,
    lastResult: skip?.status ?? null,
    lastError: skip?.errorSummary ?? null,
    activeRunId: null,
  };
}

async function enrichRuntime(
  prisma: PrismaClient,
  agentId: string,
): Promise<Partial<ManagedAgentStatus>> {
  switch (agentId) {
    case 'cinema-intelligence-monthly':
      return statusForCinemaMonthly(prisma);
    case 'cinema-intelligence-daily':
      return statusForCinemaDaily(prisma);
    case 'news-agent':
      return statusForNews(prisma);
    case 'filmmaking-agent':
      return statusForFilmmaking(prisma);
    case 'full-movie-agent':
      return statusForFullMovie(prisma);
    case 'social-health':
    case 'social-discovery':
      return statusForSocial(prisma, agentId);
    case 'youtube-url-scraper':
      return statusForYoutubeScraper(prisma);
    default:
      return { executionStatus: 'unknown' };
  }
}

export async function listManagedAgentStatuses(
  prisma: PrismaClient,
  filters?: {
    enabled?: boolean;
    category?: string;
    executionStatus?: string;
    q?: string;
  },
): Promise<ManagedAgentStatus[]> {
  await ensureAgentConfigurations(prisma);
  const configs = await prisma.agentConfiguration.findMany();
  const configMap = new Map(configs.map((c) => [c.agentId, c]));

  const rows: ManagedAgentStatus[] = [];
  for (const def of listManagedAgents()) {
    const cfg = configMap.get(def.agentId);
    const enabled = cfg?.enabled ?? true;
    const runtime = await enrichRuntime(prisma, def.agentId);
    rows.push({
      ...defToBase(def),
      enabled,
      configStatus: enabled ? 'enabled' : 'disabled',
      executionStatus: runtime.executionStatus ?? 'idle',
      lastRunAt: runtime.lastRunAt ?? null,
      lastCompletedAt: runtime.lastCompletedAt ?? null,
      nextRunAt: runtime.nextRunAt ?? null,
      lastResult: runtime.lastResult ?? null,
      lastError: runtime.lastError ?? null,
      activeRunId: runtime.activeRunId ?? null,
      updatedAt: cfg?.updatedAt.toISOString() ?? null,
      updatedById: cfg?.updatedById ?? null,
    });
  }

  return rows.filter((row) => {
    if (filters?.enabled != null && row.enabled !== filters.enabled) return false;
    if (filters?.category && row.category !== filters.category) return false;
    if (filters?.executionStatus && row.executionStatus !== filters.executionStatus) {
      return false;
    }
    if (filters?.q) {
      const q = filters.q.toLowerCase();
      if (
        !row.name.toLowerCase().includes(q) &&
        !row.agentId.toLowerCase().includes(q) &&
        !row.description.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });
}

export async function getManagedAgentStatus(
  prisma: PrismaClient,
  agentId: string,
): Promise<ManagedAgentStatus | null> {
  if (!isManagedAgentId(agentId) || !getManagedAgent(agentId)) return null;
  const all = await listManagedAgentStatuses(prisma);
  return all.find((a) => a.agentId === agentId) ?? null;
}

export async function setAgentEnabled(
  prisma: PrismaClient,
  agentId: string,
  enabled: boolean,
  opts?: { updatedById?: string | null; note?: string | null },
): Promise<SetAgentEnabledResult> {
  if (!isManagedAgentId(agentId) || !getManagedAgent(agentId)) {
    throw new Error(`Unknown agent "${agentId}"`);
  }

  await ensureAgentConfigurations(prisma);

  return prisma.$transaction(async (tx) => {
    const current = await tx.agentConfiguration.findUnique({ where: { agentId } });
    if (!current) {
      throw new Error(`Agent configuration missing for "${agentId}"`);
    }

    const previousEnabled = current.enabled;
    if (previousEnabled === enabled) {
      return {
        agentId,
        enabled,
        previousEnabled,
        updatedAt: current.updatedAt.toISOString(),
        updatedById: current.updatedById,
        unchanged: true,
      };
    }

    const updated = await tx.agentConfiguration.update({
      where: { agentId },
      data: {
        enabled,
        updatedById: opts?.updatedById ?? null,
      },
    });

    await tx.agentConfigurationAudit.create({
      data: {
        agentId,
        previousEnabled,
        newEnabled: enabled,
        changedById: opts?.updatedById ?? null,
        note: opts?.note ?? null,
      },
    });

    return {
      agentId,
      enabled: updated.enabled,
      previousEnabled,
      updatedAt: updated.updatedAt.toISOString(),
      updatedById: updated.updatedById,
      unchanged: false,
    };
  });
}

export async function getAgentExecutionHistory(
  prisma: PrismaClient,
  agentId: string,
  opts?: { limit?: number },
): Promise<AgentExecutionHistoryItem[]> {
  if (!isManagedAgentId(agentId)) return [];
  const limit = Math.min(50, Math.max(1, opts?.limit ?? 20));
  const items: AgentExecutionHistoryItem[] = [];

  const events = await prisma.agentExecutionEvent.findMany({
    where: { agentId },
    orderBy: { startedAt: 'desc' },
    take: limit,
  });
  for (const e of events) {
    items.push({
      id: e.id,
      agentId: e.agentId,
      source: 'execution_event',
      triggerType: e.triggerType,
      status: e.status,
      startedAt: e.startedAt.toISOString(),
      completedAt: e.completedAt?.toISOString() ?? null,
      skipReason: e.skipReason,
      errorSummary: e.errorSummary,
    });
  }

  if (agentId === 'news-agent') {
    const runs = await prisma.newsAgentRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    for (const r of runs) {
      items.push({
        id: r.id,
        agentId,
        source: 'news_agent_run',
        triggerType: r.triggerType,
        status: r.status,
        startedAt: r.startedAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
        skipReason: r.status === 'SKIPPED' ? r.errorSummary : null,
        errorSummary: r.errorSummary,
      });
    }
  }

  if (agentId === 'filmmaking-agent') {
    const runs = await prisma.filmmakingAgentRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    for (const r of runs) {
      items.push({
        id: r.id,
        agentId,
        source: 'filmmaking_agent_run',
        triggerType: r.runType,
        status: r.status,
        startedAt: r.startedAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
        skipReason: null,
        errorSummary: r.errorMessage,
      });
    }
  }

  if (
    agentId === 'cinema-intelligence-monthly' ||
    agentId === 'cinema-intelligence-daily'
  ) {
    const runTypes =
      agentId === 'cinema-intelligence-monthly'
        ? (['MONTHLY_FILM_INTELLIGENCE_RUN', 'RUN_CURRENT_MONTH'] as const)
        : ([
            'DAILY_RELEASE_DISCOVERY',
            'DAILY_RELEASE_VERIFICATION',
            'DAILY_THEATRE_VERIFICATION',
            'DAILY_RECONCILIATION',
          ] as const);
    const runs = await prisma.agentRun.findMany({
      where: { runType: { in: [...runTypes] } },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    for (const r of runs) {
      items.push({
        id: r.id,
        agentId,
        source: 'agent_run',
        triggerType: r.runType,
        status: r.status,
        startedAt: r.startedAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
        skipReason: null,
        errorSummary: null,
      });
    }
  }

  items.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  return items.slice(0, limit);
}

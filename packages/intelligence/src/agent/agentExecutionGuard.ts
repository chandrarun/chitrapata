import type { PrismaClient } from '@prisma/client';
import {
  getManagedAgent,
  isManagedAgentId,
  listManagedAgents,
  type ManagedAgentId,
} from './agentRegistry.js';

export const AGENT_DISABLED_REASON = 'AGENT_DISABLED' as const;
export const AGENT_CONFIG_UNAVAILABLE_REASON = 'AGENT_CONFIG_UNAVAILABLE' as const;
export const AGENT_UNKNOWN_REASON = 'AGENT_UNKNOWN' as const;

export type AgentSkipReason =
  | typeof AGENT_DISABLED_REASON
  | typeof AGENT_CONFIG_UNAVAILABLE_REASON
  | typeof AGENT_UNKNOWN_REASON;

export type AgentExecutionDecision =
  | { allowed: true; agentId: ManagedAgentId; enabled: true }
  | {
      allowed: false;
      agentId: string;
      reason: AgentSkipReason;
      executionEventId?: string;
    };

export class AgentDisabledError extends Error {
  readonly code = AGENT_DISABLED_REASON;
  constructor(public readonly agentId: string) {
    super(`Agent "${agentId}" is disabled and cannot start new executions`);
    this.name = 'AgentDisabledError';
  }
}

export class AgentConfigUnavailableError extends Error {
  readonly code = AGENT_CONFIG_UNAVAILABLE_REASON;
  constructor(
    public readonly agentId: string,
    message = `Cannot verify execution permission for agent "${agentId}"`,
  ) {
    super(message);
    this.name = 'AgentConfigUnavailableError';
  }
}

export class AgentUnknownError extends Error {
  readonly code = AGENT_UNKNOWN_REASON;
  constructor(public readonly agentId: string) {
    super(`Unknown agent "${agentId}"`);
    this.name = 'AgentUnknownError';
  }
}

/**
 * Ensure every registered agent has a configuration row.
 * New agents default to enabled so production behaviour is preserved.
 */
export async function ensureAgentConfigurations(prisma: PrismaClient): Promise<void> {
  const agents = listManagedAgents();
  const now = new Date();
  await prisma.$transaction(
    agents.map((a) =>
      prisma.agentConfiguration.upsert({
        where: { agentId: a.agentId },
        create: { agentId: a.agentId, enabled: true, createdAt: now, updatedAt: now },
        update: {},
      }),
    ),
  );
}

export async function recordAgentExecutionSkip(
  prisma: PrismaClient,
  opts: {
    agentId: string;
    triggerType: string;
    reason: AgentSkipReason;
    executionId?: string | null;
    errorSummary?: string | null;
  },
): Promise<string> {
  const startedAt = new Date();
  const event = await prisma.agentExecutionEvent.create({
    data: {
      agentId: opts.agentId,
      executionId: opts.executionId ?? null,
      triggerType: opts.triggerType,
      status: 'SKIPPED',
      skipReason: opts.reason,
      errorSummary: opts.errorSummary ?? opts.reason,
      startedAt,
      completedAt: startedAt,
    },
  });
  return event.id;
}

/**
 * Authoritative execution check. Always reads the latest DB row (fail closed on error).
 * Call immediately before starting agent work — including after a job/lock was acquired.
 */
export async function checkAgentExecutionAllowed(
  prisma: PrismaClient,
  agentId: string,
  opts?: {
    triggerType?: string;
    recordSkip?: boolean;
    executionId?: string | null;
  },
): Promise<AgentExecutionDecision> {
  const triggerType = opts?.triggerType ?? 'unknown';
  const recordSkip = opts?.recordSkip !== false;

  if (!isManagedAgentId(agentId) || !getManagedAgent(agentId)) {
    let executionEventId: string | undefined;
    if (recordSkip) {
      try {
        executionEventId = await recordAgentExecutionSkip(prisma, {
          agentId,
          triggerType,
          reason: AGENT_UNKNOWN_REASON,
          executionId: opts?.executionId,
        });
      } catch {
        /* best-effort */
      }
    }
    return { allowed: false, agentId, reason: AGENT_UNKNOWN_REASON, executionEventId };
  }

  let enabled: boolean;
  try {
    const row = await prisma.agentConfiguration.findUnique({
      where: { agentId },
      select: { enabled: true },
    });
    if (!row) {
      // Self-heal missing row as enabled (safe default matching migration seed).
      await prisma.agentConfiguration.create({
        data: { agentId, enabled: true },
      });
      enabled = true;
    } else {
      enabled = row.enabled;
    }
  } catch (err) {
    let executionEventId: string | undefined;
    if (recordSkip) {
      try {
        executionEventId = await recordAgentExecutionSkip(prisma, {
          agentId,
          triggerType,
          reason: AGENT_CONFIG_UNAVAILABLE_REASON,
          executionId: opts?.executionId,
          errorSummary: err instanceof Error ? err.message : String(err),
        });
      } catch {
        /* best-effort */
      }
    }
    return {
      allowed: false,
      agentId,
      reason: AGENT_CONFIG_UNAVAILABLE_REASON,
      executionEventId,
    };
  }

  if (!enabled) {
    let executionEventId: string | undefined;
    if (recordSkip) {
      try {
        executionEventId = await recordAgentExecutionSkip(prisma, {
          agentId,
          triggerType,
          reason: AGENT_DISABLED_REASON,
          executionId: opts?.executionId,
        });
      } catch {
        /* best-effort */
      }
    }
    return {
      allowed: false,
      agentId,
      reason: AGENT_DISABLED_REASON,
      executionEventId,
    };
  }

  return { allowed: true, agentId, enabled: true };
}

/** Throws AgentDisabledError / AgentConfigUnavailableError / AgentUnknownError when not allowed. */
export async function assertAgentExecutionAllowed(
  prisma: PrismaClient,
  agentId: string,
  opts?: {
    triggerType?: string;
    recordSkip?: boolean;
    executionId?: string | null;
  },
): Promise<void> {
  const decision = await checkAgentExecutionAllowed(prisma, agentId, opts);
  if (decision.allowed) return;
  if (decision.reason === AGENT_DISABLED_REASON) {
    throw new AgentDisabledError(agentId);
  }
  if (decision.reason === AGENT_UNKNOWN_REASON) {
    throw new AgentUnknownError(agentId);
  }
  throw new AgentConfigUnavailableError(agentId);
}

/** Read enabled flag without recording a skip (for UI / preflight). Fail closed → false. */
export async function isAgentEnabled(prisma: PrismaClient, agentId: string): Promise<boolean> {
  try {
    const row = await prisma.agentConfiguration.findUnique({
      where: { agentId },
      select: { enabled: true },
    });
    return row?.enabled === true;
  } catch {
    return false;
  }
}

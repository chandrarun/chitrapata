import type { PrismaClient } from '@prisma/client';
import { newsAgentLog } from './newsAgentLog.js';

export const NEWS_AGENT_LOCK_ID = 'news-agent';
/** TTL longer than worst-case sync; not the schedule interval. */
export const NEWS_AGENT_LOCK_TTL_MS = 45 * 60 * 1000;

let processLocalHeld = false;
let processLocalRunId: string | null = null;

export function isNewsAgentProcessLockHeld(): boolean {
  return processLocalHeld;
}

export function getNewsAgentProcessLockRunId(): string | null {
  return processLocalRunId;
}

export type AcquireNewsAgentLockResult =
  | { ok: true; staleReclaimed: boolean }
  | { ok: false; reason: 'busy' };

export async function acquireNewsAgentLock(
  prisma: PrismaClient,
  runId: string,
  opts?: { ttlMs?: number; processId?: string },
): Promise<AcquireNewsAgentLockResult> {
  if (processLocalHeld) {
    return { ok: false, reason: 'busy' };
  }

  const ttlMs = opts?.ttlMs ?? NEWS_AGENT_LOCK_TTL_MS;
  const processId = opts?.processId ?? `pid-${process.pid}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);

  await prisma.newsAgentLock.upsert({
    where: { id: NEWS_AGENT_LOCK_ID },
    create: {
      id: NEWS_AGENT_LOCK_ID,
      holderRunId: null,
      holderProcessId: null,
      acquiredAt: null,
      expiresAt: null,
    },
    update: {},
  });

  const current = await prisma.newsAgentLock.findUnique({ where: { id: NEWS_AGENT_LOCK_ID } });
  if (!current) {
    return { ok: false, reason: 'busy' };
  }

  const held =
    current.holderRunId != null &&
    current.expiresAt != null &&
    current.expiresAt.getTime() > now.getTime();

  if (held) {
    return { ok: false, reason: 'busy' };
  }

  const staleReclaimed =
    current.holderRunId != null &&
    (current.expiresAt == null || current.expiresAt.getTime() <= now.getTime());

  if (staleReclaimed) {
    newsAgentLog('LOCK_STALE_RECLAIMED', {
      runId,
      previousHolder: current.holderRunId,
    });
  }

  const updated = await prisma.newsAgentLock.updateMany({
    where: {
      id: NEWS_AGENT_LOCK_ID,
      OR: [
        { holderRunId: null },
        { expiresAt: null },
        { expiresAt: { lte: now } },
      ],
    },
    data: {
      holderRunId: runId,
      holderProcessId: processId,
      acquiredAt: now,
      expiresAt,
    },
  });

  if (updated.count === 0) {
    return { ok: false, reason: 'busy' };
  }

  processLocalHeld = true;
  processLocalRunId = runId;
  return { ok: true, staleReclaimed };
}

export async function releaseNewsAgentLock(
  prisma: PrismaClient,
  runId: string,
): Promise<void> {
  try {
    await prisma.newsAgentLock.updateMany({
      where: { id: NEWS_AGENT_LOCK_ID, holderRunId: runId },
      data: {
        holderRunId: null,
        holderProcessId: null,
        acquiredAt: null,
        expiresAt: null,
      },
    });
  } finally {
    if (processLocalRunId === runId) {
      processLocalHeld = false;
      processLocalRunId = null;
    }
  }
}

/** Test helper — reset process-local guard without DB. */
export function resetNewsAgentProcessLockForTests(): void {
  processLocalHeld = false;
  processLocalRunId = null;
}

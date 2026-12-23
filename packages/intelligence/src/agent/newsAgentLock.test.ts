import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireNewsAgentLock,
  releaseNewsAgentLock,
  resetNewsAgentProcessLockForTests,
  isNewsAgentProcessLockHeld,
  NEWS_AGENT_LOCK_ID,
} from './newsAgentLock.js';

describe('newsAgentLock', () => {
  beforeEach(() => {
    resetNewsAgentProcessLockForTests();
  });

  it('skips when process-local lock already held', async () => {
    const state = {
      holderRunId: null as string | null,
      expiresAt: null as Date | null,
    };
    const prisma = {
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({
          id: NEWS_AGENT_LOCK_ID,
          holderRunId: state.holderRunId,
          expiresAt: state.expiresAt,
        }),
        updateMany: async ({ data }: { data: { holderRunId: string; expiresAt: Date } }) => {
          state.holderRunId = data.holderRunId;
          state.expiresAt = data.expiresAt;
          return { count: 1 };
        },
      },
    } as never;

    const first = await acquireNewsAgentLock(prisma, 'run-1');
    assert.equal(first.ok, true);
    assert.equal(isNewsAgentProcessLockHeld(), true);

    const second = await acquireNewsAgentLock(prisma, 'run-2');
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.reason, 'busy');
  });

  it('reclaims expired lock (stale)', async () => {
    resetNewsAgentProcessLockForTests();
    const past = new Date(Date.now() - 60_000);
    let holder: string | null = 'old-run';
    let expiresAt: Date | null = past;
    let staleLogged = false;

    const prisma = {
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({
          id: NEWS_AGENT_LOCK_ID,
          holderRunId: holder,
          expiresAt,
        }),
        updateMany: async ({
          data,
        }: {
          data: { holderRunId: string | null; expiresAt: Date | null };
        }) => {
          if (data.holderRunId) {
            staleLogged = holder === 'old-run';
            holder = data.holderRunId;
            expiresAt = data.expiresAt;
            return { count: 1 };
          }
          holder = null;
          expiresAt = null;
          return { count: 1 };
        },
      },
    } as never;

    const result = await acquireNewsAgentLock(prisma, 'new-run');
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.staleReclaimed, true);
    assert.equal(staleLogged, true);

    await releaseNewsAgentLock(prisma, 'new-run');
    assert.equal(isNewsAgentProcessLockHeld(), false);
  });

  it('busy when DB lock held and not expired', async () => {
    resetNewsAgentProcessLockForTests();
    const future = new Date(Date.now() + 60_000);
    const prisma = {
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({
          id: NEWS_AGENT_LOCK_ID,
          holderRunId: 'other',
          expiresAt: future,
        }),
        updateMany: async () => ({ count: 0 }),
      },
    } as never;

    const result = await acquireNewsAgentLock(prisma, 'mine');
    assert.equal(result.ok, false);
  });
});

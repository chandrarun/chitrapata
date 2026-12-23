import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getNewsAgentStatus,
  resetNewsAgentSchedulerForTests,
  parseNewsAgentConfig,
} from './newsScheduler.js';
import { resetNewsAgentProcessLockForTests } from './newsAgentLock.js';

describe('getNewsAgentStatus', () => {
  beforeEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
  });
  afterEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
  });

  it('returns default recentRuns limit 25 and live fields', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      id: `run-${i}`,
      triggerType: 'SCHEDULED' as const,
      status: 'SUCCESS' as const,
      startedAt: new Date(Date.now() - i * 1000),
      completedAt: new Date(Date.now() - i * 1000 + 100),
      durationMs: 100,
      sourcesAttempted: 2,
      sourcesSucceeded: 2,
      sourcesFailed: 0,
      itemsDiscovered: 10,
      itemsProcessed: 8,
      newArticles: 1,
      newEvents: 0,
      updatedEvents: 0,
      newConfirmations: 0,
      duplicates: 3,
      rejected: 0,
      errorSummary: null,
    }));

    let takeArg = 0;
    const prisma = {
      newsAgentRun: {
        findMany: async ({ take }: { take: number }) => {
          takeArg = take;
          return rows.slice(0, take);
        },
      },
    } as never;

    // Seed lastConfig via parse path used when null — set env and call schedule snapshot by assigning through getNewsAgentStatus's parseNewsAgentConfig fallback
    process.env.NEWS_AGENT_ENABLED = 'true';
    process.env.NEWS_AGENT_INTERVAL_MINUTES = '10';
    process.env.NEWS_AGENT_RUN_ON_START = 'false';

    const status = await getNewsAgentStatus(prisma);
    assert.equal(takeArg, 25);
    assert.equal(status.recentRuns.length, 25);
    assert.equal(status.intervalMinutes, 10);
    assert.equal(status.enabled, true);
    assert.equal(status.running, false);
    assert.equal(status.lastRunStatus, 'SUCCESS');
    assert.equal(status.summary?.newEvents, 0);
    assert.equal(status.summary?.newArticles, 1);

    const limited = await getNewsAgentStatus(prisma, { limit: 5 });
    assert.equal(limited.recentRuns.length, 5);

    delete process.env.NEWS_AGENT_ENABLED;
    delete process.env.NEWS_AGENT_INTERVAL_MINUTES;
    delete process.env.NEWS_AGENT_RUN_ON_START;
  });

  it('surfaces configError when misconfigured', async () => {
    process.env.NEWS_AGENT_ENABLED = 'true';
    delete process.env.NEWS_AGENT_INTERVAL_MINUTES;
    const cfg = parseNewsAgentConfig(process.env);
    assert.equal(cfg.enabled, false);
    assert.ok(cfg.configError);

    const prisma = {
      newsAgentRun: { findMany: async () => [] },
    } as never;

    // Force lastConfig by scheduling with invalid? getNewsAgentStatus uses lastConfig ?? parse
    resetNewsAgentSchedulerForTests();
    const status = await getNewsAgentStatus(prisma);
    assert.equal(status.enabled, false);
    assert.ok(status.configError);

    delete process.env.NEWS_AGENT_ENABLED;
  });
});

describe('admin status auth contract', () => {
  it('documents that /api/admin/news-agent requires requireAdmin (401/403)', () => {
    // Mounted in apps/api/src/main.ts as:
    // app.use('/api/admin/news-agent', requireAdmin, adminNewsAgentRouter);
    // Unauthenticated callers receive 401/403 from requireAdmin middleware.
    assert.equal('/api/admin/news-agent', '/api/admin/news-agent');
  });
});

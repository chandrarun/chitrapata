import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNewsAgentConfig,
  scheduleNewsAgentRuns,
  deriveRunStatus,
  mapStatsToRunCounters,
  buildSourceResults,
  resetNewsAgentSchedulerForTests,
  setNewsAgentSchedulerClockForTests,
  getNewsAgentSchedulerSnapshot,
  type NewsAgentSourceResult,
} from './newsScheduler.js';
import type { NewsAgentStats } from './newsRunner.js';
import { emptyCatalogueStats } from './catalogueEnrichment.js';
import { emptyNotificationEmitStats } from '../notifications/emit.js';
import { resetNewsAgentProcessLockForTests } from './newsAgentLock.js';

function emptyStats(over: Partial<NewsAgentStats> = {}): NewsAgentStats {
  return {
    sourcesCollected: 0,
    fetched: 0,
    extracted: 0,
    linkedMovie: 0,
    linkedPerson: 0,
    duplicates: 0,
    rejectedSource: 0,
    created: 0,
    updated: 0,
    errors: [],
    catalogue: emptyCatalogueStats(),
    notifications: emptyNotificationEmitStats(),
    ...over,
  };
}

describe('parseNewsAgentConfig', () => {
  it('accepts NEWS_AGENT_INTERVAL_MINUTES=10 when enabled', () => {
    const cfg = parseNewsAgentConfig({
      NEWS_AGENT_ENABLED: 'true',
      NEWS_AGENT_RUN_ON_START: 'true',
      NEWS_AGENT_INTERVAL_MINUTES: '10',
    });
    assert.equal(cfg.enabled, true);
    assert.equal(cfg.intervalMinutes, 10);
    assert.equal(cfg.configError, null);
  });

  it('disables agent when interval missing (no silent fallback)', () => {
    const cfg = parseNewsAgentConfig({
      NEWS_AGENT_ENABLED: 'true',
      NEWS_AGENT_RUN_ON_START: 'true',
    });
    assert.equal(cfg.enabled, false);
    assert.equal(cfg.intervalMinutes, null);
    assert.ok(cfg.configError);
  });

  it('disables agent when interval invalid', () => {
    const cfg = parseNewsAgentConfig({
      NEWS_AGENT_ENABLED: 'true',
      NEWS_AGENT_INTERVAL_MINUTES: '0',
    });
    assert.equal(cfg.enabled, false);
    assert.ok(cfg.configError);
  });
});

describe('scheduleNewsAgentRuns singleton + SC-002 timing', () => {
  beforeEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
  });
  afterEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
  });

  it('registers at most once', () => {
    let intervalCalls = 0;
    const timers: Array<{ ms: number; fn: () => void }> = [];
    setNewsAgentSchedulerClockForTests({
      now: () => 1_000_000,
      setInterval: ((fn: () => void, ms: number) => {
        intervalCalls += 1;
        timers.push({ ms, fn: fn as () => void });
        return 1 as unknown as ReturnType<typeof setInterval>;
      }) as typeof setInterval,
      clearInterval: (() => undefined) as typeof clearInterval,
    });

    const prisma = {
      newsAgentRun: {
        create: async () => ({ id: 'x' }),
        update: async () => ({}),
        findMany: async () => [],
      },
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({
          id: 'news-agent',
          holderRunId: null,
          expiresAt: null,
        }),
        updateMany: async () => ({ count: 1 }),
      },
    } as never;

    const env = {
      NEWS_AGENT_ENABLED: 'true',
      NEWS_AGENT_RUN_ON_START: 'false',
      NEWS_AGENT_INTERVAL_MINUTES: '10',
    };

    scheduleNewsAgentRuns(prisma, env);
    scheduleNewsAgentRuns(prisma, env);
    assert.equal(intervalCalls, 1);
    assert.equal(getNewsAgentSchedulerSnapshot().scheduled, true);
  });

  it('schedules next fire at intervalMinutes * 60_000 (±30s)', () => {
    const base = 5_000_000;
    let capturedMs = 0;
    setNewsAgentSchedulerClockForTests({
      now: () => base,
      setInterval: ((fn: () => void, ms: number) => {
        capturedMs = ms;
        return 1 as unknown as ReturnType<typeof setInterval>;
      }) as typeof setInterval,
      clearInterval: (() => undefined) as typeof clearInterval,
    });

    const prisma = {
      newsAgentRun: { create: async () => ({}), update: async () => ({}), findMany: async () => [] },
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({ holderRunId: null, expiresAt: null }),
        updateMany: async () => ({ count: 1 }),
      },
    } as never;

    scheduleNewsAgentRuns(prisma, {
      NEWS_AGENT_ENABLED: 'true',
      NEWS_AGENT_RUN_ON_START: 'false',
      NEWS_AGENT_INTERVAL_MINUTES: '10',
    });

    const expected = 10 * 60_000;
    const tolerance = 30_000;
    assert.ok(Math.abs(capturedMs - expected) <= tolerance);
    const snap = getNewsAgentSchedulerSnapshot();
    assert.ok(snap.nextRunAt);
    const next = Date.parse(snap.nextRunAt!);
    assert.ok(Math.abs(next - (base + expected)) <= tolerance);
  });
});

describe('deriveRunStatus / counters', () => {
  it('maps SUCCESS / PARTIAL_SUCCESS / FAILED', () => {
    const ok: NewsAgentSourceResult[] = [
      {
        sourceName: 'a',
        status: 'SUCCESS',
        startedAt: 't',
        itemsFetched: 1,
        itemsProcessed: 1,
      },
    ];
    assert.equal(deriveRunStatus(ok), 'SUCCESS');

    const mix: NewsAgentSourceResult[] = [
      { ...ok[0]!, sourceName: 'a' },
      {
        sourceName: 'b',
        status: 'FAILED',
        startedAt: 't',
        itemsFetched: 0,
        itemsProcessed: 0,
        errorMessage: 'timeout',
      },
    ];
    assert.equal(deriveRunStatus(mix), 'PARTIAL_SUCCESS');

    const allFail: NewsAgentSourceResult[] = [
      {
        sourceName: 'a',
        status: 'FAILED',
        startedAt: 't',
        itemsFetched: 0,
        itemsProcessed: 0,
      },
    ];
    assert.equal(deriveRunStatus(allFail), 'FAILED');
  });

  it('maps NewsAgentStats counters with event fields = 0', () => {
    const stats = emptyStats({
      sourcesCollected: 3,
      fetched: 10,
      extracted: 8,
      created: 2,
      duplicates: 5,
      rejectedSource: 1,
    });
    const sources = buildSourceResults(stats);
    const counters = mapStatsToRunCounters(stats, sources);
    assert.equal(counters.newArticles, 2);
    assert.equal(counters.newEvents, 0);
    assert.equal(counters.updatedEvents, 0);
    assert.equal(counters.newConfirmations, 0);
    assert.equal(counters.duplicates, 5);
    assert.equal(counters.rejected, 1);
  });

  it('zero sources finalizes with empty sourceResults → SUCCESS', () => {
    const stats = emptyStats({ sourcesCollected: 0 });
    const sources = buildSourceResults(stats);
    assert.equal(sources.length, 0);
    assert.equal(deriveRunStatus(sources), 'SUCCESS');
  });

  it('never SUCCESS when a source failed', () => {
    const stats = emptyStats({
      sourcesCollected: 2,
      fetched: 5,
      extracted: 4,
      errors: ['feed boom'],
    });
    const sources = buildSourceResults(stats);
    const status = deriveRunStatus(sources);
    assert.notEqual(status, 'SUCCESS');
    assert.ok(sources.some((s) => s.status === 'FAILED' && s.errorMessage));
  });
});

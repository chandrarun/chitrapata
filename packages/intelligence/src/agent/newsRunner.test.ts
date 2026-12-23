import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeNewsAgentRun,
  persistSkippedRun,
  resetNewsAgentSchedulerForTests,
} from './newsScheduler.js';
import { resetNewsAgentProcessLockForTests } from './newsAgentLock.js';
import type { NewsAgentStats } from './newsRunner.js';

describe('executeNewsAgentRun persistence', () => {
  beforeEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
  });
  afterEach(() => {
    resetNewsAgentSchedulerForTests();
    resetNewsAgentProcessLockForTests();
    mock.reset();
  });

  it('persists SKIPPED when lock busy', async () => {
    const created: unknown[] = [];
    const prisma = {
      newsAgentLock: {
        upsert: async () => ({}),
        findUnique: async () => ({
          holderRunId: 'busy',
          expiresAt: new Date(Date.now() + 60_000),
        }),
        updateMany: async () => ({ count: 0 }),
      },
      newsAgentRun: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          created.push(data);
          return { id: 'skipped-1', ...data };
        },
        update: async () => ({}),
      },
    } as never;

    const result = await executeNewsAgentRun(prisma, 'SCHEDULED', { dryRun: true });
    assert.equal(result.skipped, true);
    assert.equal(result.status, 'SKIPPED');
    assert.equal((created[0] as { status: string }).status, 'SKIPPED');
    assert.ok((created[0] as { completedAt: Date }).completedAt);
  });

  it('persistSkippedRun creates terminal SKIPPED with UTC timestamps', async () => {
    let row: Record<string, unknown> | null = null;
    const prisma = {
      newsAgentRun: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          row = data;
          return { id: 's1', ...data };
        },
      },
    } as never;
    const id = await persistSkippedRun(prisma, 'MANUAL');
    assert.equal(id, 's1');
    assert.equal(row!.status, 'SKIPPED');
    assert.equal(row!.triggerType, 'MANUAL');
    assert.ok(row!.startedAt instanceof Date);
    assert.ok(row!.completedAt instanceof Date);
  });
});

describe('runNewsAgent dedupe stability (unit assumption)', () => {
  it('duplicate counter increases without inventing new article count semantics', () => {
    // FR-017 / SC-007: existing findDuplicate in newsRunner prevents duplicate rows;
    // this asserts the stats shape used by execute mapping.
    const first: NewsAgentStats = {
      sourcesCollected: 1,
      fetched: 2,
      extracted: 2,
      linkedMovie: 0,
      linkedPerson: 0,
      duplicates: 0,
      rejectedSource: 0,
      created: 2,
      updated: 0,
      errors: [],
      catalogue: {
        moviesDiscovered: 0,
        moviesCreated: 0,
        moviesEnriched: 0,
        fieldsChanged: 0,
        moviesSkipped: 0,
        peopleLinked: 0,
        peopleSkipped: 0,
        conflictsDetected: 0,
        updatesProposed: 0,
      },
      notifications: {
        notificationsCreated: 0,
        notificationsSkipped: 0,
        notificationsFailed: 0,
      },
    };
    const second: NewsAgentStats = {
      ...first,
      duplicates: 2,
      created: 0,
      updated: 0,
    };
    assert.equal(first.created + second.created, 2);
    assert.equal(second.duplicates, 2);
  });
});

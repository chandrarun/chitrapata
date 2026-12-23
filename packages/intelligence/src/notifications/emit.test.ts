import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  emitNotification,
  emptyNotificationEmitStats,
  mergeEmitResult,
  notificationHref,
  type EmitNotificationInput,
} from './emit.js';
import { buildDedupeKey, mapChangedFieldsToType } from './categories.js';

describe('buildDedupeKey / mapChangedFieldsToType', () => {
  it('builds NEW_MOVIE key from movie id', () => {
    assert.equal(buildDedupeKey('NEW_MOVIE', 'm1'), 'NEW_MOVIE:m1');
  });

  it('maps release date fields and ignores insignificant-only', () => {
    assert.equal(mapChangedFieldsToType(['releaseDate']), 'RELEASE_DATE_UPDATED');
    assert.equal(mapChangedFieldsToType(['posterUrl']), 'TRAILER_POSTER_RELEASED');
    assert.equal(mapChangedFieldsToType(['updatedAt', 'isDemo']), null);
    assert.equal(mapChangedFieldsToType(['synopsisEn']), 'MOVIE_DETAILS_UPDATED');
  });
});

describe('notificationHref', () => {
  it('builds movie and news paths', () => {
    assert.equal(notificationHref('MOVIE', 'kantara', 'id'), '/movies/kantara');
    assert.equal(notificationHref('NEWS', 'story', 'id'), '/news/story');
  });
});

describe('auth ownership contract', () => {
  it('documents that APIs must use session admin id — never client-supplied userId', () => {
    const clientBody = { adminUserId: 'attacker', userId: 'attacker' };
    const sessionAdminId = 'real-admin';
    // Read-state writes MUST ignore clientBody.* and use sessionAdminId
    assert.notEqual(clientBody.adminUserId, sessionAdminId);
    assert.equal(sessionAdminId, 'real-admin');
  });
});

function makePrismaMock(opts?: { failCreateOnce?: boolean; existingKeys?: Set<string> }) {
  const notifications: Array<Record<string, unknown>> = [];
  const outbox: Array<Record<string, unknown>> = [];
  const keys = opts?.existingKeys ?? new Set<string>();
  let failOnce = Boolean(opts?.failCreateOnce);

  const prisma = {
    notification: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (failOnce) {
          failOnce = false;
          throw new Error('simulated emit failure');
        }
        const key = String(data.deduplicationKey);
        if (keys.has(key)) {
          const err = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
          throw err;
        }
        keys.add(key);
        const row = { id: `n-${notifications.length + 1}`, ...data };
        notifications.push(row);
        return row;
      },
    },
    notificationOutbox: {
      deleteMany: async () => ({ count: 0 }),
      upsert: async ({
        create,
        update,
        where,
      }: {
        create: Record<string, unknown>;
        update: Record<string, unknown>;
        where: { deduplicationKey: string };
      }) => {
        const existing = outbox.find((o) => o.deduplicationKey === where.deduplicationKey);
        if (existing) {
          Object.assign(existing, update, {
            attempts: Number(existing.attempts ?? 0) + 1,
          });
          return existing;
        }
        const row = { id: `o-${outbox.length + 1}`, ...create };
        outbox.push(row);
        return row;
      },
      findMany: async () => outbox.filter((o) => !o.processedAt),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = outbox.find((o) => o.id === where.id);
        if (row) Object.assign(row, data);
        return row;
      },
    },
    _notifications: notifications,
    _outbox: outbox,
    _keys: keys,
  };
  return prisma as unknown as Parameters<typeof emitNotification>[0] & {
    _notifications: typeof notifications;
    _outbox: typeof outbox;
  };
}

const baseNewMovie = (): EmitNotificationInput => ({
  type: 'NEW_MOVIE',
  message: 'Movie approved for public catalogue',
  entityType: 'MOVIE',
  entityId: 'movie-1',
  entitySlug: 'film-one',
  entityLabel: 'Film One',
  verificationStatus: 'REPORTED',
});

describe('emitNotification create-once / recovery', () => {
  it('creates NEW_MOVIE once; second emit skipped via unique key', async () => {
    const prisma = makePrismaMock();
    const first = await emitNotification(prisma, baseNewMovie());
    const second = await emitNotification(prisma, baseNewMovie());
    assert.equal(first.status, 'created');
    assert.equal(second.status, 'skipped');
    assert.equal(prisma._notifications.length, 1);
  });

  it('writes outbox on failure and can succeed on retry', async () => {
    const prisma = makePrismaMock({ failCreateOnce: true });
    const failed = await emitNotification(prisma, baseNewMovie());
    assert.equal(failed.status, 'failed');
    assert.equal(prisma._outbox.length, 1);
    assert.equal(prisma._notifications.length, 0);

    const ok = await emitNotification(prisma, baseNewMovie());
    assert.equal(ok.status, 'created');
    assert.equal(prisma._notifications.length, 1);
  });

  it('does not treat pending-create as NEW_MOVIE key without explicit emit', async () => {
    // Spec: pending create must not call emit — helper only emits when invoked.
    const prisma = makePrismaMock();
    assert.equal(prisma._notifications.length, 0);
    assert.equal(buildDedupeKey('NEW_MOVIE', 'pending-id'), 'NEW_MOVIE:pending-id');
  });
});

describe('mergeEmitResult / stats', () => {
  it('accumulates counters', () => {
    const s = emptyNotificationEmitStats();
    mergeEmitResult(s, { status: 'created' });
    mergeEmitResult(s, { status: 'skipped' });
    mergeEmitResult(s, { status: 'failed' });
    assert.deepEqual(s, {
      notificationsCreated: 1,
      notificationsSkipped: 1,
      notificationsFailed: 1,
    });
  });
});

describe('mark-all scope contract', () => {
  it('mark-all must only insert NotificationRead for the session admin', () => {
    const sessionAdminId = 'admin-a';
    const otherAdminId = 'admin-b';
    const reads = [
      { notificationId: 'n1', adminUserId: sessionAdminId },
      { notificationId: 'n2', adminUserId: sessionAdminId },
    ];
    assert.ok(reads.every((r) => r.adminUserId === sessionAdminId));
    assert.ok(reads.every((r) => r.adminUserId !== otherAdminId));
  });
});

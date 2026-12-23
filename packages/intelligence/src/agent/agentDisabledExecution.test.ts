import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeNewsAgentRun, resetNewsAgentSchedulerForTests } from './newsScheduler.js';
import { resetNewsAgentProcessLockForTests } from './newsAgentLock.js';
import { AGENT_IDS } from './agentRegistry.js';
import { AGENT_DISABLED_REASON } from './agentExecutionGuard.js';
import { runMonthlyIntelligence } from './runner.js';
import { AgentDisabledError } from './agentExecutionGuard.js';

function makeGuardPrisma(enabled: boolean) {
  const newsRuns: Array<{ id: string; status: string; errorSummary: string | null }> = [];
  const events: unknown[] = [];

  return {
    agentConfiguration: {
      findUnique: async ({ where }: { where: { agentId: string } }) => ({
        agentId: where.agentId,
        enabled,
      }),
      create: async ({ data }: { data: { agentId: string; enabled: boolean } }) => data,
    },
    agentExecutionEvent: {
      create: async ({ data }: { data: { agentId: string; skipReason?: string } }) => {
        const id = `evt-${events.length + 1}`;
        events.push({ id, ...data });
        return { id, ...data };
      },
    },
    newsAgentLock: {
      upsert: async () => ({}),
      findUnique: async () => ({
        id: 'news-agent-lock',
        holderRunId: null,
        expiresAt: null,
      }),
      updateMany: async () => ({ count: 1 }),
    },
    newsAgentRun: {
      create: async ({
        data,
      }: {
        data: {
          id?: string;
          status: string;
          errorSummary?: string | null;
          triggerType?: string;
          startedAt?: Date;
          completedAt?: Date;
          durationMs?: number;
          sourceResults?: unknown;
        };
      }) => {
        const id = data.id ?? `run-${newsRuns.length + 1}`;
        const row = {
          id,
          status: data.status,
          errorSummary: data.errorSummary ?? null,
        };
        newsRuns.push(row);
        return row;
      },
      update: async () => ({}),
    },
    agentRun: {
      create: async () => {
        throw new Error('should not create AgentRun when disabled');
      },
    },
    _newsRuns: newsRuns,
    _events: events,
  };
}

describe('disabled agent execution entry points', () => {
  beforeEach(() => {
    resetNewsAgentProcessLockForTests();
    resetNewsAgentSchedulerForTests();
  });

  it('executeNewsAgentRun skips without running when news agent is disabled', async () => {
    const prisma = makeGuardPrisma(false);
    const result = await executeNewsAgentRun(prisma as never, 'MANUAL', { dryRun: true });
    assert.equal(result.skipped, true);
    assert.equal(result.status, 'SKIPPED');
    assert.ok(prisma._newsRuns.some((r) => r.errorSummary === AGENT_DISABLED_REASON));
    assert.ok(
      prisma._events.some(
        (e) => (e as { skipReason?: string }).skipReason === AGENT_DISABLED_REASON,
      ),
    );
  });

  it('runMonthlyIntelligence throws AgentDisabledError when monthly agent is disabled', async () => {
    const prisma = makeGuardPrisma(false);
    // Override findUnique to key off monthly id specifically.
    prisma.agentConfiguration.findUnique = async ({
      where,
    }: {
      where: { agentId: string };
    }) => ({
      agentId: where.agentId,
      enabled: where.agentId !== AGENT_IDS.CINEMA_MONTHLY,
    });

    await assert.rejects(
      () => runMonthlyIntelligence(prisma as never, { triggerType: 'manual' }),
      (err: unknown) => err instanceof AgentDisabledError,
    );
  });
});

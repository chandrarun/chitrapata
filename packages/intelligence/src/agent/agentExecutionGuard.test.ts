import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_CONFIG_UNAVAILABLE_REASON,
  AGENT_DISABLED_REASON,
  AgentConfigUnavailableError,
  AgentDisabledError,
  assertAgentExecutionAllowed,
  checkAgentExecutionAllowed,
  ensureAgentConfigurations,
} from './agentExecutionGuard.js';
import { AGENT_IDS, listManagedAgents } from './agentRegistry.js';

type ConfigRow = { agentId: string; enabled: boolean };

function makePrisma(opts?: {
  configs?: Map<string, ConfigRow>;
  failRead?: boolean;
  failWrite?: boolean;
}) {
  const configs = opts?.configs ?? new Map<string, ConfigRow>();
  const events: unknown[] = [];

  const prisma = {
    agentConfiguration: {
      findUnique: async ({ where }: { where: { agentId: string } }) => {
        if (opts?.failRead) throw new Error('db down');
        return configs.get(where.agentId) ?? null;
      },
      create: async ({ data }: { data: ConfigRow }) => {
        if (opts?.failWrite) throw new Error('db write fail');
        configs.set(data.agentId, { agentId: data.agentId, enabled: data.enabled });
        return data;
      },
      upsert: async ({
        where,
        create,
      }: {
        where: { agentId: string };
        create: ConfigRow & { createdAt?: Date; updatedAt?: Date };
        update: object;
      }) => {
        if (!configs.has(where.agentId)) {
          configs.set(where.agentId, { agentId: create.agentId, enabled: create.enabled });
        }
        return configs.get(where.agentId)!;
      },
      findMany: async () => [...configs.values()],
      update: async ({
        where,
        data,
      }: {
        where: { agentId: string };
        data: { enabled: boolean; updatedById?: string | null };
      }) => {
        const row = configs.get(where.agentId)!;
        row.enabled = data.enabled;
        return { ...row, updatedAt: new Date(), updatedById: data.updatedById ?? null };
      },
    },
    agentConfigurationAudit: {
      create: async ({ data }: { data: unknown }) => data,
    },
    agentExecutionEvent: {
      create: async ({ data }: { data: unknown }) => {
        const id = `evt-${events.length + 1}`;
        events.push({ id, ...(data as object) });
        return { id, ...(data as object) };
      },
    },
    $transaction: async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return arg;
    },
    _events: events,
    _configs: configs,
  };

  return prisma;
}

describe('agentExecutionGuard', () => {
  beforeEach(() => {
    /* isolation via fresh prisma mocks per test */
  });

  it('allows execution when agent is enabled', async () => {
    const prisma = makePrisma({
      configs: new Map([
        [AGENT_IDS.NEWS, { agentId: AGENT_IDS.NEWS, enabled: true }],
      ]),
    });
    const decision = await checkAgentExecutionAllowed(prisma as never, AGENT_IDS.NEWS, {
      triggerType: 'scheduled',
    });
    assert.equal(decision.allowed, true);
  });

  it('rejects disabled agent and records AGENT_DISABLED skip', async () => {
    const prisma = makePrisma({
      configs: new Map([
        [AGENT_IDS.NEWS, { agentId: AGENT_IDS.NEWS, enabled: false }],
      ]),
    });
    const decision = await checkAgentExecutionAllowed(prisma as never, AGENT_IDS.NEWS, {
      triggerType: 'manual',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) {
      assert.equal(decision.reason, AGENT_DISABLED_REASON);
      assert.ok(decision.executionEventId);
    }
    assert.equal(prisma._events.length, 1);
  });

  it('assertAgentExecutionAllowed throws AgentDisabledError', async () => {
    const prisma = makePrisma({
      configs: new Map([
        [AGENT_IDS.CINEMA_MONTHLY, { agentId: AGENT_IDS.CINEMA_MONTHLY, enabled: false }],
      ]),
    });
    await assert.rejects(
      () => assertAgentExecutionAllowed(prisma as never, AGENT_IDS.CINEMA_MONTHLY),
      (err: unknown) => err instanceof AgentDisabledError,
    );
  });

  it('fails closed when configuration cannot be read', async () => {
    const prisma = makePrisma({ failRead: true });
    const decision = await checkAgentExecutionAllowed(prisma as never, AGENT_IDS.NEWS, {
      triggerType: 'scheduled',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) {
      assert.equal(decision.reason, AGENT_CONFIG_UNAVAILABLE_REASON);
    }
    await assert.rejects(
      () => assertAgentExecutionAllowed(prisma as never, AGENT_IDS.NEWS, { recordSkip: false }),
      (err: unknown) => err instanceof AgentConfigUnavailableError,
    );
  });

  it('self-heals missing config row as enabled', async () => {
    const prisma = makePrisma();
    const decision = await checkAgentExecutionAllowed(prisma as never, AGENT_IDS.FULL_MOVIE, {
      triggerType: 'manual',
    });
    assert.equal(decision.allowed, true);
    assert.equal(prisma._configs.get(AGENT_IDS.FULL_MOVIE)?.enabled, true);
  });

  it('ensureAgentConfigurations seeds all registered agents enabled', async () => {
    const prisma = makePrisma();
    await ensureAgentConfigurations(prisma as never);
    assert.equal(prisma._configs.size, listManagedAgents().length);
    for (const a of listManagedAgents()) {
      assert.equal(prisma._configs.get(a.agentId)?.enabled, true);
    }
  });

  it('rejects unknown agent ids', async () => {
    const prisma = makePrisma();
    const decision = await checkAgentExecutionAllowed(prisma as never, 'not-a-real-agent', {
      triggerType: 'manual',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) assert.equal(decision.reason, 'AGENT_UNKNOWN');
  });
});

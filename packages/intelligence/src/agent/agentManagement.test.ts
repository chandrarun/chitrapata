import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setAgentEnabled } from './agentManagement.js';
import { AGENT_IDS, listManagedAgents } from './agentRegistry.js';

function makePrisma() {
  const configs = new Map(
    listManagedAgents().map((a) => [
      a.agentId,
      {
        agentId: a.agentId,
        enabled: true,
        updatedAt: new Date('2026-01-01T00:00:00Z'),
        updatedById: null as string | null,
      },
    ]),
  );
  const audits: unknown[] = [];

  const prisma = {
    agentConfiguration: {
      findMany: async () => [...configs.values()],
      findUnique: async ({ where }: { where: { agentId: string } }) =>
        configs.get(where.agentId) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { agentId: string };
        create: { agentId: string; enabled: boolean };
        update: object;
      }) => {
        if (!configs.has(where.agentId)) {
          configs.set(where.agentId, {
            agentId: create.agentId,
            enabled: create.enabled,
            updatedAt: new Date(),
            updatedById: null,
          });
        }
        return configs.get(where.agentId)!;
      },
      update: async ({
        where,
        data,
      }: {
        where: { agentId: string };
        data: { enabled: boolean; updatedById?: string | null };
      }) => {
        const row = configs.get(where.agentId)!;
        const next = {
          ...row,
          enabled: data.enabled,
          updatedById: data.updatedById ?? null,
          updatedAt: new Date(),
        };
        configs.set(where.agentId, next);
        return { ...next };
      },
    },
    agentConfigurationAudit: {
      create: async ({ data }: { data: unknown }) => {
        audits.push(data);
        return data;
      },
    },
    agentExecutionEvent: {
      findFirst: async () => null,
      findMany: async () => [],
    },
    agentRun: { findFirst: async () => null, findMany: async () => [] },
    newsAgentRun: { findMany: async () => [] },
    filmmakingAgentRun: { findFirst: async () => null, findMany: async () => [] },
    $transaction: async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return arg;
    },
    _configs: configs,
    _audits: audits,
  };

  return prisma;
}

describe('agentManagement.setAgentEnabled', () => {
  it('disables an enabled agent and writes an audit row', async () => {
    const prisma = makePrisma();
    const result = await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, false, {
      updatedById: 'admin-1',
      note: 'maintenance',
    });
    assert.equal(result.enabled, false);
    assert.equal(result.previousEnabled, true);
    assert.equal(result.unchanged, false);
    assert.equal(prisma._configs.get(AGENT_IDS.NEWS)?.enabled, false);
    assert.equal(prisma._audits.length, 1);
  });

  it('enables a disabled agent', async () => {
    const prisma = makePrisma();
    await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, false, { updatedById: 'admin-1' });
    const result = await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, true, {
      updatedById: 'admin-1',
    });
    assert.equal(result.enabled, true);
    assert.equal(result.previousEnabled, false);
    assert.equal(result.unchanged, false);
    assert.equal(prisma._audits.length, 2);
  });

  it('treats repeated enable/disable as safe no-ops', async () => {
    const prisma = makePrisma();
    const first = await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, true);
    assert.equal(first.unchanged, true);
    assert.equal(prisma._audits.length, 0);

    await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, false);
    const second = await setAgentEnabled(prisma as never, AGENT_IDS.NEWS, false);
    assert.equal(second.unchanged, true);
    assert.equal(prisma._audits.length, 1);
  });

  it('rejects unknown agent ids', async () => {
    const prisma = makePrisma();
    await assert.rejects(() => setAgentEnabled(prisma as never, 'nope', false));
  });
});

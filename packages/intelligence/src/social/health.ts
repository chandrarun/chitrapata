import type { PrismaClient } from '@prisma/client';
import { createDefaultSocialProviders, getSocialProvider } from './providers/registry.js';
import { applyVerificationDecision, recordHandleChange } from './verification.js';
import { extractHandle } from './normalize.js';
import { AGENT_IDS } from '../agent/agentRegistry.js';
import { assertAgentExecutionAllowed } from '../agent/agentExecutionGuard.js';

const INTERVAL_DAYS: Record<string, number> = {
  VERIFIED_OFFICIAL: 30,
  LIKELY_OFFICIAL: 14,
  NEEDS_REVIEW: 7,
};

export async function runSocialAccountHealthCheck(prisma: PrismaClient, limit = 50) {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.SOCIAL_HEALTH, {
    triggerType: 'scheduled',
  });

  const now = Date.now();
  const accounts = await prisma.personSocialAccount.findMany({
    where: {
      isActive: true,
      verificationStatus: { in: ['VERIFIED_OFFICIAL', 'LIKELY_OFFICIAL', 'NEEDS_REVIEW'] },
    },
    take: limit * 3,
    orderBy: { lastCheckedAt: 'asc' },
  });

  const due = accounts.filter((a) => {
    const days = INTERVAL_DAYS[a.verificationStatus] ?? 30;
    if (!a.lastCheckedAt) return true;
    return now - a.lastCheckedAt.getTime() >= days * 86_400_000;
  }).slice(0, limit);

  const providers = createDefaultSocialProviders();
  let checked = 0;
  let inactivated = 0;

  for (const account of due) {
    const provider = getSocialProvider(account.platform, providers);
    if (!provider) continue;
    const result = await provider.validateAccount({
      platform: account.platform,
      profileUrl: account.profileUrl,
      handle: account.handle,
      discoveryEvidenceType: 'OTHER',
      discoverySourceType: 'SEARCH',
      discoveryDescription: 'health',
    });
    checked += 1;

    if (!result.exists || !result.ok) {
      await applyVerificationDecision(prisma, account.id, {
        newStatus: 'INACTIVE',
        newScore: account.confidenceScore ? Number(account.confidenceScore) : null,
        reason: result.reason ?? 'Account no longer resolves during health check',
      });
      await prisma.personSocialAccount.update({
        where: { id: account.id },
        data: { isActive: false, lastCheckedAt: new Date() },
      });
      inactivated += 1;
      continue;
    }

    const details = await provider.getAccountDetails({
      platform: account.platform,
      profileUrl: account.profileUrl,
      handle: account.handle,
      discoveryEvidenceType: 'OTHER',
      discoverySourceType: 'SEARCH',
      discoveryDescription: 'health',
    });
    const newHandle = details?.handle ?? extractHandle(account.profileUrl, account.platform);
    if (newHandle && newHandle !== account.handle) {
      await recordHandleChange(prisma, account.id, account.handle, newHandle, 'health_check');
    } else {
      await prisma.personSocialAccount.update({
        where: { id: account.id },
        data: { lastCheckedAt: new Date() },
      });
    }
  }

  return { checked, inactivated, due: due.length };
}

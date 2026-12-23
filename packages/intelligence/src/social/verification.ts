import type { PrismaClient, SocialVerificationStatus } from '@prisma/client';

export async function applyVerificationDecision(
  prisma: PrismaClient,
  accountId: string,
  opts: {
    newStatus: SocialVerificationStatus;
    newScore?: number | null;
    reason: string;
    reviewedBy?: string | null;
  },
) {
  const account = await prisma.personSocialAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error(`Account not found: ${accountId}`);

  if (
    account.verificationStatus === opts.newStatus &&
    Number(account.confidenceScore ?? -1) === Number(opts.newScore ?? -1)
  ) {
    return account;
  }

  await prisma.socialAccountVerificationHistory.create({
    data: {
      socialAccountId: accountId,
      previousStatus: account.verificationStatus,
      newStatus: opts.newStatus,
      previousScore: account.confidenceScore,
      newScore: opts.newScore ?? null,
      reason: opts.reason,
      reviewedBy: opts.reviewedBy ?? null,
      reviewedAt: opts.reviewedBy ? new Date() : null,
    },
  });

  return prisma.personSocialAccount.update({
    where: { id: accountId },
    data: {
      verificationStatus: opts.newStatus,
      confidenceScore: opts.newScore ?? account.confidenceScore,
      lastVerifiedAt: new Date(),
      lastCheckedAt: new Date(),
    },
  });
}

/** Mirror VERIFIED_OFFICIAL accounts onto legacy Person URL columns. */
export async function syncPersonFlatSocialUrls(prisma: PrismaClient, personId: string) {
  const accounts = await prisma.personSocialAccount.findMany({
    where: {
      personId,
      isActive: true,
      verificationStatus: 'VERIFIED_OFFICIAL',
    },
  });

  const pick = (platform: string) =>
    accounts.find((a) => a.platform === platform)?.profileUrl ?? undefined;

  await prisma.person.update({
    where: { id: personId },
    data: {
      instagramUrl: pick('INSTAGRAM') ?? undefined,
      twitterUrl: pick('X') ?? undefined,
    },
  });
}

export async function recordHandleChange(
  prisma: PrismaClient,
  accountId: string,
  oldHandle: string | null | undefined,
  newHandle: string | null | undefined,
  source = 'health_check',
) {
  if ((oldHandle ?? null) === (newHandle ?? null)) return;
  await prisma.socialAccountHandleHistory.create({
    data: {
      socialAccountId: accountId,
      oldHandle: oldHandle ?? null,
      newHandle: newHandle ?? null,
      source,
    },
  });
  await prisma.personSocialAccount.update({
    where: { id: accountId },
    data: { handle: newHandle ?? null, lastCheckedAt: new Date() },
  });
}

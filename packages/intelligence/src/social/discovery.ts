import type { PrismaClient } from '@prisma/client';
import { mergeSocialConfig, SOCIAL_CONFIG_KEY, type SocialVerificationConfig } from './config.js';
import { createDefaultSocialProviders } from './providers/registry.js';
import { personSocialAliases } from './normalize.js';
import { normalizeProfileUrl, extractHandle } from './normalize.js';
import { scoreSocialEvidence } from './scoring.js';
import type { PersonForSocial, SocialAccountCandidate, SocialProvider } from './types.js';
import { applyVerificationDecision, syncPersonFlatSocialUrls } from './verification.js';
import { AGENT_IDS } from '../agent/agentRegistry.js';
import { assertAgentExecutionAllowed } from '../agent/agentExecutionGuard.js';

export async function loadSocialVerificationConfig(
  prisma: PrismaClient,
): Promise<SocialVerificationConfig> {
  const row = await prisma.intelligenceConfig.findUnique({ where: { key: SOCIAL_CONFIG_KEY } });
  return mergeSocialConfig(row?.value);
}

export async function saveSocialVerificationConfig(
  prisma: PrismaClient,
  cfg: SocialVerificationConfig,
): Promise<SocialVerificationConfig> {
  await prisma.intelligenceConfig.upsert({
    where: { key: SOCIAL_CONFIG_KEY },
    create: { key: SOCIAL_CONFIG_KEY, value: cfg as object },
    update: { value: cfg as object },
  });
  return cfg;
}

export async function loadPersonForSocial(
  prisma: PrismaClient,
  personId: string,
): Promise<PersonForSocial | null> {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    include: {
      aliases: { take: 20 },
      castCredits: { take: 12, include: { movie: { select: { titleEn: true } } } },
      crewCredits: { take: 12, include: { movie: { select: { titleEn: true } } } },
    },
  });
  if (!person) return null;
  const movies = [
    ...person.castCredits.map((c) => c.movie.titleEn),
    ...person.crewCredits.map((c) => c.movie.titleEn),
  ];
  return {
    id: person.id,
    slug: person.slug,
    nameEn: person.nameEn,
    nameKn: person.nameKn,
    wikipediaUrl: person.wikipediaUrl,
    instagramUrl: person.instagramUrl,
    twitterUrl: person.twitterUrl,
    imdbUrl: person.imdbUrl,
    aliases: person.aliases.map((a) => a.alias),
    knownMovieTitles: [...new Set(movies)].slice(0, 20),
  };
}

export async function upsertCandidateAccount(
  prisma: PrismaClient,
  personId: string,
  candidate: SocialAccountCandidate,
) {
  const profileUrl = normalizeProfileUrl(candidate.profileUrl, candidate.platform);
  if (!profileUrl) return null;

  const handle = candidate.handle ?? extractHandle(profileUrl, candidate.platform);
  const platformUserId = candidate.platformUserId || undefined;

  const existing = await prisma.personSocialAccount.findUnique({
    where: { platform_profileUrl: { platform: candidate.platform, profileUrl } },
  });

  const account =
    existing ??
    (await prisma.personSocialAccount.create({
      data: {
        personId,
        platform: candidate.platform,
        profileUrl,
        handle,
        ...(platformUserId ? { platformUserId } : {}),
        displayName: candidate.displayName,
        bio: candidate.bio,
        profileImageUrl: candidate.profileImageUrl,
        verificationStatus: 'UNVERIFIED',
      },
    }));

  // Attach discovery evidence if not already present for this type+url
  const dup = await prisma.socialAccountEvidence.findFirst({
    where: {
      socialAccountId: account.id,
      evidenceType: candidate.discoveryEvidenceType,
      sourceUrl: candidate.discoverySourceUrl ?? undefined,
    },
  });
  if (!dup) {
    await prisma.socialAccountEvidence.create({
      data: {
        socialAccountId: account.id,
        evidenceType: candidate.discoveryEvidenceType,
        sourceType: candidate.discoverySourceType,
        sourceUrl: candidate.discoverySourceUrl,
        sourceName: candidate.discoverySourceName,
        evidenceDescription: candidate.discoveryDescription,
        evidenceStrength: candidate.discoveryStrength ?? 2,
      },
    });
  }

  // Identity match when display name aligns
  const person = await prisma.person.findUnique({ where: { id: personId } });
  if (
    person &&
    candidate.displayName &&
    candidate.displayName.toLowerCase().includes(person.nameEn.split(' ')[0]!.toLowerCase())
  ) {
    const idMatch = await prisma.socialAccountEvidence.findFirst({
      where: { socialAccountId: account.id, evidenceType: 'IDENTITY_MATCH' },
    });
    if (!idMatch) {
      await prisma.socialAccountEvidence.create({
        data: {
          socialAccountId: account.id,
          evidenceType: 'IDENTITY_MATCH',
          sourceType: 'SEARCH',
          evidenceDescription: `Display name "${candidate.displayName}" matches person ${person.nameEn}`,
          evidenceStrength: 10,
        },
      });
    }
  }

  return account;
}

export async function discoverSocialAccountsForPerson(
  prisma: PrismaClient,
  personId: string,
  providers: SocialProvider[] = createDefaultSocialProviders(),
) {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.SOCIAL_DISCOVERY, {
    triggerType: 'manual',
  });

  const person = await loadPersonForSocial(prisma, personId);
  if (!person) throw new Error(`Person not found: ${personId}`);

  const aliases = personSocialAliases(person);
  person.aliases = aliases;

  const now = new Date();
  const run = await prisma.agentRun.create({
    data: {
      runType: 'SOCIAL_DISCOVERY',
      status: 'RUNNING',
      targetMonth: now.getUTCMonth() + 1,
      targetYear: now.getUTCFullYear(),
      startedAt: now,
      reportJson: { personId, aliases },
    },
  });

  let created = 0;
  try {
    for (const provider of providers) {
      const candidates = await provider.discoverAccounts(person);
      for (const c of candidates) {
        const row = await upsertCandidateAccount(prisma, personId, c);
        if (row) created += 1;
      }
    }
    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        candidatesFound: created,
        reportJson: { personId, aliases, candidatesUpserted: created },
      },
    });
  } catch (err) {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        errorCount: 1,
        errors: { message: err instanceof Error ? err.message : String(err) },
      },
    });
    throw err;
  }

  return { personId, candidatesUpserted: created, aliases };
}

export async function reverifySocialAccount(prisma: PrismaClient, accountId: string) {
  await assertAgentExecutionAllowed(prisma, AGENT_IDS.SOCIAL_DISCOVERY, {
    triggerType: 'manual',
  });

  const cfg = await loadSocialVerificationConfig(prisma);
  const account = await prisma.personSocialAccount.findUnique({
    where: { id: accountId },
    include: { evidence: true },
  });
  if (!account) throw new Error(`Account not found: ${accountId}`);

  const scored = scoreSocialEvidence(
    account.evidence.map((e) => ({
      evidenceType: e.evidenceType,
      sourceType: e.sourceType,
      sourceUrl: e.sourceUrl,
      sourceName: e.sourceName,
      evidenceDescription: e.evidenceDescription,
      evidenceStrength: Number(e.evidenceStrength),
    })),
    cfg,
  );

  await applyVerificationDecision(prisma, account.id, {
    newStatus: scored.status,
    newScore: scored.score,
    reason: `Automatic scoring: ${scored.score} (primary=${scored.hasPrimaryOfficial})`,
  });

  if (scored.status === 'VERIFIED_OFFICIAL') {
    await syncPersonFlatSocialUrls(prisma, account.personId);
  }

  return scored;
}

export async function reverifyPersonSocialAccounts(prisma: PrismaClient, personId: string) {
  const accounts = await prisma.personSocialAccount.findMany({ where: { personId } });
  const results = [];
  for (const a of accounts) {
    results.push({ accountId: a.id, ...(await reverifySocialAccount(prisma, a.id)) });
  }
  return results;
}

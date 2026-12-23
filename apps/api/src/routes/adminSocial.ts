import { Router } from 'express';
import {
  SocialPlatform,
  SocialVerificationStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import {
  applyVerificationDecision,
  discoverSocialAccountsForPerson,
  loadSocialVerificationConfig,
  reverifyPersonSocialAccounts,
  reverifySocialAccount,
  runSocialAccountHealthCheck,
  saveSocialVerificationConfig,
  syncPersonFlatSocialUrls,
  mergeSocialConfig,
  DEFAULT_SOCIAL_VERIFICATION_CONFIG,
} from '@chitrapata/intelligence';

export const adminSocialRouter = Router();

adminSocialRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const grouped = await prisma.personSocialAccount.groupBy({
      by: ['verificationStatus'],
      _count: { _all: true },
    });
    const count = (s: SocialVerificationStatus) =>
      grouped.find((g) => g.verificationStatus === s)?._count._all ?? 0;
    const total = grouped.reduce((a, g) => a + g._count._all, 0);
    res.json({
      data: {
        candidatesFound: total,
        verifiedOfficial: count('VERIFIED_OFFICIAL'),
        likelyOfficial: count('LIKELY_OFFICIAL'),
        needsReview: count('NEEDS_REVIEW'),
        unverified: count('UNVERIFIED'),
        rejected: count('REJECTED'),
        inactive: count('INACTIVE'),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.get('/accounts', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const status = req.query.status as string | undefined;
    const platform = req.query.platform as string | undefined;
    const personId = req.query.personId as string | undefined;
    const q = (req.query.q as string | undefined)?.trim();

    const where: Prisma.PersonSocialAccountWhereInput = {};
    if (status && Object.values(SocialVerificationStatus).includes(status as SocialVerificationStatus)) {
      where.verificationStatus = status as SocialVerificationStatus;
    }
    if (platform && Object.values(SocialPlatform).includes(platform as SocialPlatform)) {
      where.platform = platform as SocialPlatform;
    }
    if (personId) where.personId = personId;
    if (q) {
      where.OR = [
        { handle: { contains: q, mode: 'insensitive' } },
        { profileUrl: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { person: { nameEn: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.personSocialAccount.count({ where }),
      prisma.personSocialAccount.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ updatedAt: 'desc' }],
        include: {
          person: { select: { id: true, slug: true, nameEn: true, nameKn: true } },
          _count: { select: { evidence: true } },
        },
      }),
    ]);

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.get('/accounts/:id', async (req, res, next) => {
  try {
    const account = await prisma.personSocialAccount.findUnique({
      where: { id: req.params.id },
      include: {
        person: { select: { id: true, slug: true, nameEn: true, nameKn: true, portraitUrl: true } },
        evidence: { orderBy: { discoveredAt: 'desc' } },
        verificationHistory: { orderBy: { createdAt: 'desc' }, take: 20 },
        handleHistory: { orderBy: { changedAt: 'desc' }, take: 10 },
      },
    });
    if (!account) throw new HttpError(404, 'Social account not found');
    res.json({ data: account });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.get('/accounts/:id/evidence', async (req, res, next) => {
  try {
    const evidence = await prisma.socialAccountEvidence.findMany({
      where: { socialAccountId: req.params.id },
      orderBy: { discoveredAt: 'desc' },
    });
    res.json({ data: evidence });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/accounts/:id/evidence', async (req, res, next) => {
  try {
    const {
      evidenceType,
      sourceType,
      sourceUrl,
      sourceName,
      evidenceDescription,
      evidenceStrength,
    } = req.body ?? {};
    if (!evidenceType || !sourceType || !evidenceDescription) {
      throw new HttpError(400, 'evidenceType, sourceType, evidenceDescription required');
    }
    const account = await prisma.personSocialAccount.findUnique({ where: { id: req.params.id } });
    if (!account) throw new HttpError(404, 'Social account not found');

    const evidence = await prisma.socialAccountEvidence.create({
      data: {
        socialAccountId: account.id,
        evidenceType,
        sourceType,
        sourceUrl: sourceUrl ?? null,
        sourceName: sourceName ?? null,
        evidenceDescription: String(evidenceDescription),
        evidenceStrength: Number(evidenceStrength ?? 5),
      },
    });
    const scored = await reverifySocialAccount(prisma, account.id);
    res.status(201).json({ data: { evidence, scoring: scored } });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/accounts/:id/verify', async (req, res, next) => {
  try {
    const reason = String(req.body?.reason ?? 'Manual editorial approval');
    const reviewedBy = req.body?.reviewedBy ? String(req.body.reviewedBy) : 'admin';
    const updated = await applyVerificationDecision(prisma, req.params.id, {
      newStatus: 'VERIFIED_OFFICIAL',
      newScore: 100,
      reason,
      reviewedBy,
    });
    await syncPersonFlatSocialUrls(prisma, updated.personId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/accounts/:id/reject', async (req, res, next) => {
  try {
    const reason = String(req.body?.reason ?? 'Rejected by editor');
    const reviewedBy = req.body?.reviewedBy ? String(req.body.reviewedBy) : 'admin';
    const updated = await applyVerificationDecision(prisma, req.params.id, {
      newStatus: 'REJECTED',
      reason,
      reviewedBy,
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/accounts/:id/request-review', async (req, res, next) => {
  try {
    const reason = String(req.body?.reason ?? 'Flagged for editorial review');
    const reviewedBy = req.body?.reviewedBy ? String(req.body.reviewedBy) : 'admin';
    const updated = await applyVerificationDecision(prisma, req.params.id, {
      newStatus: 'NEEDS_REVIEW',
      reason,
      reviewedBy,
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/discovery/person/:personId', async (req, res, next) => {
  try {
    const result = await discoverSocialAccountsForPerson(prisma, req.params.personId);
    res.status(202).json({ data: result });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/reverify/person/:personId', async (req, res, next) => {
  try {
    const results = await reverifyPersonSocialAccounts(prisma, req.params.personId);
    res.json({ data: results });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/reverify/account/:accountId', async (req, res, next) => {
  try {
    const scored = await reverifySocialAccount(prisma, req.params.accountId);
    res.json({ data: scored });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/health/run', async (_req, res, next) => {
  try {
    const result = await runSocialAccountHealthCheck(prisma);
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.get('/config', async (_req, res, next) => {
  try {
    const cfg = await loadSocialVerificationConfig(prisma);
    res.json({ data: cfg });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.put('/config', async (req, res, next) => {
  try {
    const merged = mergeSocialConfig({
      ...DEFAULT_SOCIAL_VERIFICATION_CONFIG,
      ...(req.body ?? {}),
    });
    const saved = await saveSocialVerificationConfig(prisma, merged);
    res.json({ data: saved });
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.get('/claims', async (req, res, next) => {
  try {
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>);
    const [total, data] = await Promise.all([
      prisma.profileClaim.count(),
      prisma.profileClaim.findMany({
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: { person: { select: { id: true, slug: true, nameEn: true } } },
      }),
    ]);
    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

adminSocialRouter.post('/claims', async (req, res, next) => {
  try {
    const { personId, claimantId, submittedAccounts, verificationMethod } = req.body ?? {};
    if (!personId || !submittedAccounts) {
      throw new HttpError(400, 'personId and submittedAccounts required');
    }
    const person = await prisma.person.findUnique({ where: { id: personId } });
    if (!person) throw new HttpError(404, 'Person not found');
    const claim = await prisma.profileClaim.create({
      data: {
        personId,
        claimantId: claimantId ?? null,
        submittedAccounts,
        verificationMethod: verificationMethod ?? null,
        status: 'PENDING',
      },
    });
    // Never auto-verify from claim submission alone
    res.status(201).json({ data: claim });
  } catch (err) {
    next(err);
  }
});

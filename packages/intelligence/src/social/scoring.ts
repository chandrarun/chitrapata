import {
  DEFAULT_SOCIAL_VERIFICATION_CONFIG,
  statusFromScore,
  type SocialVerificationConfig,
} from './config.js';
import type {
  EvidenceInput,
  ScoringResult,
  SocialEvidenceSourceType,
  SocialEvidenceType,
} from './types.js';

/** Cap total score at 100; contribution uses config weights (not raw evidenceStrength alone). */
export function scoreSocialEvidence(
  evidence: EvidenceInput[],
  cfg: SocialVerificationConfig = DEFAULT_SOCIAL_VERIFICATION_CONFIG,
): ScoringResult {
  const breakdown: ScoringResult['breakdown'] = [];
  let score = 0;
  const seenTypes = new Set<SocialEvidenceType>();

  for (const e of evidence) {
    // Deduplicate by evidence type for scoring (strongest instance wins)
    const weight = cfg.weights[e.evidenceType] ?? 0;
    const contribution = Math.min(weight, Math.max(0, Number(e.evidenceStrength) || weight));
    if (seenTypes.has(e.evidenceType)) {
      const prev = breakdown.find((b) => b.evidenceType === e.evidenceType);
      if (prev && contribution > prev.contribution) {
        score += contribution - prev.contribution;
        prev.contribution = contribution;
        prev.strength = Number(e.evidenceStrength) || weight;
      }
      continue;
    }
    seenTypes.add(e.evidenceType);
    score += contribution;
    breakdown.push({
      evidenceType: e.evidenceType,
      strength: Number(e.evidenceStrength) || weight,
      contribution,
    });
  }

  score = Math.min(100, Math.round(score * 100) / 100);

  const hasPrimaryOfficial = evidence.some((e) =>
    isPrimaryOfficialEvidence(e.evidenceType, e.sourceType, cfg),
  );

  const status = statusFromScore(score, hasPrimaryOfficial, cfg);

  return { score, status, hasPrimaryOfficial, breakdown };
}

export function isPrimaryOfficialEvidence(
  evidenceType: SocialEvidenceType,
  sourceType: SocialEvidenceSourceType,
  cfg: SocialVerificationConfig = DEFAULT_SOCIAL_VERIFICATION_CONFIG,
): boolean {
  if (!cfg.primarySourceTypes.includes(sourceType)) return false;
  return (
    evidenceType === 'OFFICIAL_WEBSITE_LINK' ||
    evidenceType === 'PERSON_CLAIM' ||
    evidenceType === 'OFFICIAL_PRODUCTION_HOUSE_LINK' ||
    evidenceType === 'OFFICIAL_MOVIE_ACCOUNT_LINK' ||
    evidenceType === 'OFFICIAL_DISTRIBUTOR_LINK' ||
    evidenceType === 'OFFICIAL_INDUSTRY_ORGANIZATION_LINK' ||
    evidenceType === 'CROSS_PLATFORM_REFERENCE'
  );
}

/** True when evidence set is weak-only (search/fan/identity without primary). */
export function isWeakOnlyEvidence(evidence: EvidenceInput[]): boolean {
  const weak: SocialEvidenceType[] = [
    'SEARCH_DISCOVERY',
    'FAN_PAGE_REFERENCE',
    'IDENTITY_MATCH',
    'BIO_MATCH',
    'PHOTO_MATCH',
    'FILMOGRAPHY_MATCH',
    'VERIFIED_PLATFORM_ACCOUNT',
    'STRUCTURED_DATABASE_REFERENCE',
    'MEDIA_PUBLICATION_REFERENCE',
  ];
  if (!evidence.length) return true;
  return evidence.every(
    (e) =>
      weak.includes(e.evidenceType) ||
      e.sourceType === 'SEARCH' ||
      e.sourceType === 'COMMUNITY' ||
      e.sourceType === 'STRUCTURED_DATABASE',
  );
}

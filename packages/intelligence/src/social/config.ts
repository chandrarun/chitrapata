import type { SocialEvidenceType, SocialEvidenceSourceType, SocialVerificationStatus } from './types.js';

export type SocialVerificationConfig = {
  weights: Record<SocialEvidenceType, number>;
  thresholds: {
    verifiedOfficial: number;
    likelyOfficial: number;
    needsReview: number;
  };
  requirePrimaryForVerified: boolean;
  primarySourceTypes: SocialEvidenceSourceType[];
};

export const DEFAULT_SOCIAL_VERIFICATION_CONFIG: SocialVerificationConfig = {
  weights: {
    OFFICIAL_WEBSITE_LINK: 40,
    PERSON_CLAIM: 40,
    OFFICIAL_PRODUCTION_HOUSE_LINK: 20,
    OFFICIAL_MOVIE_ACCOUNT_LINK: 20,
    OFFICIAL_DISTRIBUTOR_LINK: 15,
    OFFICIAL_INDUSTRY_ORGANIZATION_LINK: 15,
    CROSS_PLATFORM_REFERENCE: 15,
    VERIFIED_PLATFORM_ACCOUNT: 10,
    IDENTITY_MATCH: 10,
    BIO_MATCH: 5,
    PHOTO_MATCH: 5,
    FILMOGRAPHY_MATCH: 5,
    CONTACT_LINK: 5,
    MEDIA_PUBLICATION_REFERENCE: 5,
    STRUCTURED_DATABASE_REFERENCE: 5,
    SEARCH_DISCOVERY: 2,
    FAN_PAGE_REFERENCE: 1,
    OTHER: 1,
  },
  thresholds: {
    verifiedOfficial: 90,
    likelyOfficial: 70,
    needsReview: 40,
  },
  requirePrimaryForVerified: true,
  primarySourceTypes: ['PRIMARY', 'OFFICIAL'],
};

export const SOCIAL_CONFIG_KEY = 'social_verification';

export function mergeSocialConfig(raw: unknown): SocialVerificationConfig {
  const base = structuredClone(DEFAULT_SOCIAL_VERIFICATION_CONFIG);
  if (!raw || typeof raw !== 'object') return base;
  const o = raw as Partial<SocialVerificationConfig>;
  if (o.weights && typeof o.weights === 'object') {
    base.weights = { ...base.weights, ...o.weights };
  }
  if (o.thresholds && typeof o.thresholds === 'object') {
    base.thresholds = { ...base.thresholds, ...o.thresholds };
  }
  if (typeof o.requirePrimaryForVerified === 'boolean') {
    base.requirePrimaryForVerified = o.requirePrimaryForVerified;
  }
  if (Array.isArray(o.primarySourceTypes) && o.primarySourceTypes.length) {
    base.primarySourceTypes = o.primarySourceTypes;
  }
  return base;
}

export function statusFromScore(
  score: number,
  hasPrimaryOfficial: boolean,
  cfg: SocialVerificationConfig = DEFAULT_SOCIAL_VERIFICATION_CONFIG,
): SocialVerificationStatus {
  const { verifiedOfficial, likelyOfficial, needsReview } = cfg.thresholds;
  if (score >= verifiedOfficial) {
    if (cfg.requirePrimaryForVerified && !hasPrimaryOfficial) {
      return score >= likelyOfficial ? 'LIKELY_OFFICIAL' : 'NEEDS_REVIEW';
    }
    return 'VERIFIED_OFFICIAL';
  }
  if (score >= likelyOfficial) return 'LIKELY_OFFICIAL';
  if (score >= needsReview) return 'NEEDS_REVIEW';
  return 'UNVERIFIED';
}

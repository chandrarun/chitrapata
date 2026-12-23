/**
 * Social Identity Intelligence — shared types & provider contract.
 * DISCOVERED ACCOUNT ≠ OFFICIAL ACCOUNT
 */

export type SocialPlatform =
  | 'INSTAGRAM'
  | 'FACEBOOK'
  | 'YOUTUBE'
  | 'X'
  | 'THREADS'
  | 'WEBSITE';

export type SocialEvidenceType =
  | 'OFFICIAL_WEBSITE_LINK'
  | 'PERSON_CLAIM'
  | 'OFFICIAL_PRODUCTION_HOUSE_LINK'
  | 'OFFICIAL_MOVIE_ACCOUNT_LINK'
  | 'OFFICIAL_DISTRIBUTOR_LINK'
  | 'OFFICIAL_INDUSTRY_ORGANIZATION_LINK'
  | 'CROSS_PLATFORM_REFERENCE'
  | 'VERIFIED_PLATFORM_ACCOUNT'
  | 'IDENTITY_MATCH'
  | 'BIO_MATCH'
  | 'PHOTO_MATCH'
  | 'FILMOGRAPHY_MATCH'
  | 'CONTACT_LINK'
  | 'MEDIA_PUBLICATION_REFERENCE'
  | 'SEARCH_DISCOVERY'
  | 'FAN_PAGE_REFERENCE'
  | 'STRUCTURED_DATABASE_REFERENCE'
  | 'OTHER';

export type SocialEvidenceSourceType =
  | 'PRIMARY'
  | 'OFFICIAL'
  | 'INDUSTRY'
  | 'NEWS'
  | 'STRUCTURED_DATABASE'
  | 'SEARCH'
  | 'COMMUNITY';

export type SocialVerificationStatus =
  | 'VERIFIED_OFFICIAL'
  | 'LIKELY_OFFICIAL'
  | 'NEEDS_REVIEW'
  | 'UNVERIFIED'
  | 'REJECTED'
  | 'INACTIVE';

export type PersonForSocial = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  wikipediaUrl?: string | null;
  instagramUrl?: string | null;
  twitterUrl?: string | null;
  imdbUrl?: string | null;
  aliases?: string[];
  knownMovieTitles?: string[];
};

export type SocialAccountCandidate = {
  platform: SocialPlatform;
  profileUrl: string;
  handle?: string | null;
  platformUserId?: string | null;
  displayName?: string | null;
  bio?: string | null;
  profileImageUrl?: string | null;
  discoveryEvidenceType: SocialEvidenceType;
  discoverySourceType: SocialEvidenceSourceType;
  discoverySourceUrl?: string | null;
  discoverySourceName?: string | null;
  discoveryDescription: string;
  discoveryStrength?: number;
};

export type SocialAccountDetails = {
  exists: boolean;
  handle?: string | null;
  displayName?: string | null;
  bio?: string | null;
  profileImageUrl?: string | null;
  isPrivate?: boolean;
  platformUserId?: string | null;
};

export type ProviderValidationResult = {
  ok: boolean;
  exists: boolean;
  handleChanged?: boolean;
  previousHandle?: string | null;
  newHandle?: string | null;
  reason?: string;
};

export interface SocialProvider {
  platform: SocialPlatform;
  discoverAccounts(person: PersonForSocial): Promise<SocialAccountCandidate[]>;
  getAccountDetails(account: SocialAccountCandidate): Promise<SocialAccountDetails | null>;
  validateAccount(account: SocialAccountCandidate): Promise<ProviderValidationResult>;
}

export type EvidenceInput = {
  evidenceType: SocialEvidenceType;
  sourceType: SocialEvidenceSourceType;
  sourceUrl?: string | null;
  sourceName?: string | null;
  evidenceDescription: string;
  evidenceStrength: number;
};

export type ScoringResult = {
  score: number;
  status: SocialVerificationStatus;
  hasPrimaryOfficial: boolean;
  breakdown: { evidenceType: SocialEvidenceType; strength: number; contribution: number }[];
};

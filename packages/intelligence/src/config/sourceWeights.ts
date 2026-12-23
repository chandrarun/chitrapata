/** Configurable source weights — defaults only; override via IntelligenceConfig. */
export const DEFAULT_SOURCE_WEIGHTS: Record<string, number> = {
  OFFICIAL_PRODUCTION: 1.0,
  OFFICIAL_MOVIE: 1.0,
  OFFICIAL_DISTRIBUTOR: 0.95,
  OFFICIAL_PERSON: 0.95,
  OFFICIAL_SOCIAL: 0.9,
  OFFICIAL_EXHIBITOR: 0.9,
  KFCC: 0.95,
  CBFC: 0.98,
  GOVERNMENT: 0.98,
  KARNATAKA_CHALANACHITRA_ACADEMY: 0.95,
  BIFFES: 0.95,
  NEWS_PUBLICATION: 0.75,
  NEWS: 0.75,
  PRESS: 0.75,
  STRUCTURED_DATABASE: 0.7,
  DATABASE: 0.7,
  YOUTUBE: 0.65,
  SOCIAL: 0.5,
  OFFICIAL: 0.9,
  PRODUCTION: 0.95,
  DISCOVERY_ONLY: 0.25,
};

export const DEFAULT_CONFIDENCE_THRESHOLDS = {
  autoApprove: 0.95,
  propose: 0.8,
  review: 0.6,
  rejectBelow: 0.6,
} as const;

/** Fields that may be auto-approved when confidence is high enough. */
export const SAFE_AUTO_APPROVE_FIELDS = new Set([
  'genres',
  'tmdbId',
  'imdbId',
  'alternateTitles',
  'officialWebsite',
  'posterUrl',
  'backdropUrl',
  'runtimeMinutes',
  'synopsisEn',
  'synopsisKn',
]);

/** High-impact fields that always require stronger evidence / review. */
export const HIGH_IMPACT_FIELDS = new Set([
  'releaseDate',
  'verifiedReleaseDate',
  'status',
  'productionStatus',
  'theatricalStatus',
  'director',
  'producer',
  'cast',
  'crew',
  'certification',
  'industry',
  'language',
]);

/**
 * Chitrapata owns canonical film facts (especially release dates).
 * External providers are evidence only — never sole authority.
 */
export const RELEASE_DATE_OWNER = 'Chitrapata';

export const AGENT_NAME = 'Chitrapata Cinema Intelligence Agent';
export const AGENT_ID = 'ChitrapataCinemaIntelligenceAgent';

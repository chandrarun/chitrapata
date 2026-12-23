export type {
  SocialPlatform,
  SocialEvidenceType,
  SocialEvidenceSourceType,
  SocialVerificationStatus,
  PersonForSocial,
  SocialAccountCandidate,
  SocialAccountDetails,
  ProviderValidationResult,
  SocialProvider,
  EvidenceInput,
  ScoringResult,
} from './types.js';

export {
  DEFAULT_SOCIAL_VERIFICATION_CONFIG,
  SOCIAL_CONFIG_KEY,
  mergeSocialConfig,
  statusFromScore,
} from './config.js';
export type { SocialVerificationConfig } from './config.js';

export {
  normalizeProfileUrl,
  detectPlatform,
  extractHandle,
  personSocialAliases,
  discoveryQueries,
} from './normalize.js';

export {
  scoreSocialEvidence,
  isPrimaryOfficialEvidence,
  isWeakOnlyEvidence,
} from './scoring.js';

export {
  createDefaultSocialProviders,
  getSocialProvider,
  InstagramProvider,
  FacebookProvider,
  YouTubeProvider,
  XProvider,
  ThreadsProvider,
  WebsiteProvider,
} from './providers/registry.js';

export {
  loadSocialVerificationConfig,
  saveSocialVerificationConfig,
  loadPersonForSocial,
  upsertCandidateAccount,
  discoverSocialAccountsForPerson,
  reverifySocialAccount,
  reverifyPersonSocialAccounts,
} from './discovery.js';

export {
  applyVerificationDecision,
  syncPersonFlatSocialUrls,
  recordHandleChange,
} from './verification.js';

export { runSocialAccountHealthCheck } from './health.js';

import type {
  PersonForSocial,
  ProviderValidationResult,
  SocialAccountCandidate,
  SocialAccountDetails,
  SocialPlatform,
  SocialProvider,
} from '../types.js';
import { extractHandle, normalizeProfileUrl } from '../normalize.js';

function baseValidate(url: string): ProviderValidationResult {
  const normalized = normalizeProfileUrl(url);
  return {
    ok: Boolean(normalized),
    exists: Boolean(normalized),
    reason: normalized ? 'url_normalized' : 'invalid_url',
  };
}

function fromKnownUrl(
  platform: SocialPlatform,
  url: string | null | undefined,
  person: PersonForSocial,
  sourceName: string,
): SocialAccountCandidate | null {
  if (!url) return null;
  const profileUrl = normalizeProfileUrl(url, platform);
  if (!profileUrl) return null;
  return {
    platform,
    profileUrl,
    handle: extractHandle(profileUrl, platform),
    displayName: person.nameEn,
    discoveryEvidenceType: 'STRUCTURED_DATABASE_REFERENCE',
    discoverySourceType: 'STRUCTURED_DATABASE',
    discoverySourceName: sourceName,
    discoverySourceUrl: url,
    discoveryDescription: `${sourceName} listed this ${platform} URL for ${person.nameEn}`,
    discoveryStrength: 5,
  };
}

/** Instagram — discovery from known Person fields / structured sources only (no private scrape). */
export const InstagramProvider: SocialProvider = {
  platform: 'INSTAGRAM',
  async discoverAccounts(person) {
    const c = fromKnownUrl('INSTAGRAM', person.instagramUrl, person, 'Person.instagramUrl');
    return c ? [c] : [];
  },
  async getAccountDetails(account): Promise<SocialAccountDetails | null> {
    return {
      exists: true,
      handle: account.handle ?? extractHandle(account.profileUrl, 'INSTAGRAM'),
      displayName: account.displayName ?? null,
      bio: account.bio ?? null,
      isPrivate: false,
    };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

export const FacebookProvider: SocialProvider = {
  platform: 'FACEBOOK',
  async discoverAccounts() {
    return [];
  },
  async getAccountDetails(account) {
    return { exists: true, handle: account.handle ?? null, displayName: account.displayName ?? null };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

export const YouTubeProvider: SocialProvider = {
  platform: 'YOUTUBE',
  async discoverAccounts() {
    return [];
  },
  async getAccountDetails(account) {
    return { exists: true, handle: account.handle ?? null, displayName: account.displayName ?? null };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

export const XProvider: SocialProvider = {
  platform: 'X',
  async discoverAccounts(person) {
    const c = fromKnownUrl('X', person.twitterUrl, person, 'Person.twitterUrl');
    return c ? [c] : [];
  },
  async getAccountDetails(account) {
    return { exists: true, handle: account.handle ?? extractHandle(account.profileUrl, 'X') };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

export const ThreadsProvider: SocialProvider = {
  platform: 'THREADS',
  async discoverAccounts() {
    return [];
  },
  async getAccountDetails(account) {
    return { exists: true, handle: account.handle ?? null };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

/** Official personal website — PRIMARY when confirmed as person's site. */
export const WebsiteProvider: SocialProvider = {
  platform: 'WEBSITE',
  async discoverAccounts(person) {
    // Wikipedia is structured-database discovery, not a personal website claim
    if (!person.wikipediaUrl) return [];
    const profileUrl = normalizeProfileUrl(person.wikipediaUrl, 'WEBSITE');
    if (!profileUrl) return [];
    return [
      {
        platform: 'WEBSITE',
        profileUrl,
        handle: extractHandle(profileUrl, 'WEBSITE'),
        displayName: person.nameEn,
        discoveryEvidenceType: 'STRUCTURED_DATABASE_REFERENCE',
        discoverySourceType: 'STRUCTURED_DATABASE',
        discoverySourceName: 'Wikipedia',
        discoverySourceUrl: person.wikipediaUrl,
        discoveryDescription: `Wikipedia URL associated with ${person.nameEn}`,
        discoveryStrength: 5,
      },
    ];
  },
  async getAccountDetails(account) {
    return { exists: true, handle: account.handle ?? null, displayName: account.displayName ?? null };
  },
  async validateAccount(account) {
    return baseValidate(account.profileUrl);
  },
};

export function createDefaultSocialProviders(): SocialProvider[] {
  return [
    InstagramProvider,
    FacebookProvider,
    YouTubeProvider,
    XProvider,
    ThreadsProvider,
    WebsiteProvider,
  ];
}

export function getSocialProvider(
  platform: SocialPlatform,
  providers = createDefaultSocialProviders(),
): SocialProvider | undefined {
  return providers.find((p) => p.platform === platform);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreSocialEvidence, isWeakOnlyEvidence } from './scoring.js';
import { DEFAULT_SOCIAL_VERIFICATION_CONFIG } from './config.js';
import type { EvidenceInput } from './types.js';

test('official website + production + identity → VERIFIED_OFFICIAL', () => {
  const evidence: EvidenceInput[] = [
    {
      evidenceType: 'OFFICIAL_WEBSITE_LINK',
      sourceType: 'PRIMARY',
      evidenceDescription: 'Site links to IG',
      evidenceStrength: 40,
    },
    {
      evidenceType: 'OFFICIAL_PRODUCTION_HOUSE_LINK',
      sourceType: 'OFFICIAL',
      evidenceDescription: 'Prod house',
      evidenceStrength: 20,
    },
    {
      evidenceType: 'OFFICIAL_MOVIE_ACCOUNT_LINK',
      sourceType: 'OFFICIAL',
      evidenceDescription: 'Movie IG',
      evidenceStrength: 20,
    },
    {
      evidenceType: 'CROSS_PLATFORM_REFERENCE',
      sourceType: 'OFFICIAL',
      evidenceDescription: 'YT links IG',
      evidenceStrength: 15,
    },
    {
      evidenceType: 'IDENTITY_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Name match',
      evidenceStrength: 10,
    },
  ];
  const r = scoreSocialEvidence(evidence);
  assert.equal(r.status, 'VERIFIED_OFFICIAL');
  assert.ok(r.score >= 90);
  assert.equal(r.hasPrimaryOfficial, true);
});

test('search-only + name match → UNVERIFIED (not official)', () => {
  const evidence: EvidenceInput[] = [
    {
      evidenceType: 'SEARCH_DISCOVERY',
      sourceType: 'SEARCH',
      evidenceDescription: 'Google hit',
      evidenceStrength: 2,
    },
    {
      evidenceType: 'IDENTITY_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Name match',
      evidenceStrength: 10,
    },
  ];
  const r = scoreSocialEvidence(evidence);
  assert.notEqual(r.status, 'VERIFIED_OFFICIAL');
  assert.ok(r.score < 40);
  assert.equal(isWeakOnlyEvidence(evidence), true);
});

test('fan page + high weak signals without primary → NOT VERIFIED_OFFICIAL', () => {
  const evidence: EvidenceInput[] = [
    {
      evidenceType: 'FAN_PAGE_REFERENCE',
      sourceType: 'COMMUNITY',
      evidenceDescription: 'Fan page',
      evidenceStrength: 1,
    },
    {
      evidenceType: 'SEARCH_DISCOVERY',
      sourceType: 'SEARCH',
      evidenceDescription: 'Search',
      evidenceStrength: 2,
    },
    {
      evidenceType: 'IDENTITY_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Name',
      evidenceStrength: 10,
    },
    {
      evidenceType: 'BIO_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Bio',
      evidenceStrength: 5,
    },
    {
      evidenceType: 'PHOTO_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Photo',
      evidenceStrength: 5,
    },
    {
      evidenceType: 'FILMOGRAPHY_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Films',
      evidenceStrength: 5,
    },
    {
      evidenceType: 'VERIFIED_PLATFORM_ACCOUNT',
      sourceType: 'SEARCH',
      evidenceDescription: 'Badge',
      evidenceStrength: 10,
    },
    {
      evidenceType: 'STRUCTURED_DATABASE_REFERENCE',
      sourceType: 'STRUCTURED_DATABASE',
      evidenceDescription: 'TMDB',
      evidenceStrength: 5,
    },
    {
      evidenceType: 'MEDIA_PUBLICATION_REFERENCE',
      sourceType: 'NEWS',
      evidenceDescription: 'News',
      evidenceStrength: 5,
    },
  ];
  // Even if sum is high, without PRIMARY/OFFICIAL primary types → not VERIFIED_OFFICIAL
  const r = scoreSocialEvidence(evidence, {
    ...DEFAULT_SOCIAL_VERIFICATION_CONFIG,
    // Force a high weak sum to prove the primary gate
    weights: {
      ...DEFAULT_SOCIAL_VERIFICATION_CONFIG.weights,
      IDENTITY_MATCH: 30,
      VERIFIED_PLATFORM_ACCOUNT: 30,
      STRUCTURED_DATABASE_REFERENCE: 30,
      MEDIA_PUBLICATION_REFERENCE: 20,
    },
  });
  assert.notEqual(r.status, 'VERIFIED_OFFICIAL');
  assert.equal(r.hasPrimaryOfficial, false);
});

test('score >= 90 without primary → LIKELY_OFFICIAL not VERIFIED', () => {
  const evidence: EvidenceInput[] = [
    {
      evidenceType: 'STRUCTURED_DATABASE_REFERENCE',
      sourceType: 'STRUCTURED_DATABASE',
      evidenceDescription: 'Wiki',
      evidenceStrength: 40,
    },
    {
      evidenceType: 'IDENTITY_MATCH',
      sourceType: 'SEARCH',
      evidenceDescription: 'Name',
      evidenceStrength: 40,
    },
    {
      evidenceType: 'MEDIA_PUBLICATION_REFERENCE',
      sourceType: 'NEWS',
      evidenceDescription: 'Press',
      evidenceStrength: 20,
    },
  ];
  const r = scoreSocialEvidence(evidence, {
    ...DEFAULT_SOCIAL_VERIFICATION_CONFIG,
    weights: {
      ...DEFAULT_SOCIAL_VERIFICATION_CONFIG.weights,
      STRUCTURED_DATABASE_REFERENCE: 40,
      IDENTITY_MATCH: 40,
      MEDIA_PUBLICATION_REFERENCE: 20,
    },
  });
  assert.ok(r.score >= 90);
  assert.equal(r.hasPrimaryOfficial, false);
  assert.equal(r.status, 'LIKELY_OFFICIAL');
});

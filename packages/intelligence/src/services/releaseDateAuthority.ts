/**
 * Chitrapata owns the canonical release date.
 * External providers (TMDB, IMDb, news, booking sites, …) are evidence providers only.
 * No single external database is authoritative.
 */

import { getSourceWeight } from './confidence.js';

/** Source types that may establish or change the Chitrapata canonical release date. */
export const CANONICAL_RELEASE_SOURCE_TYPES = new Set([
  'OFFICIAL_PRODUCTION',
  'OFFICIAL_MOVIE',
  'OFFICIAL_DISTRIBUTOR',
  'OFFICIAL_EXHIBITOR',
  'OFFICIAL_THEATRE',
  'OFFICIAL_SOCIAL',
  'OFFICIAL_PERSON',
  'CBFC',
  'GOVERNMENT',
  'KFCC',
]);

/** Evidence-only providers — never sole authority for canonical release date. */
export const EVIDENCE_ONLY_RELEASE_SOURCE_TYPES = new Set([
  'STRUCTURED_DATABASE',
  'DATABASE',
  'NEWS_PUBLICATION',
  'NEWS',
  'PRESS',
  'YOUTUBE',
  'SOCIAL',
  'DISCOVERY_ONLY',
  'BOOKING_PLATFORM',
  'WIKIDATA',
  'IMDB',
  'TMDB',
]);

export type ReleaseDateClaim = {
  value: string; // YYYY-MM-DD
  sourceType: string;
  sourceId?: string | null;
  sourceName?: string;
  sourceUrl?: string | null;
  official?: boolean;
};

export type CanonicalReleaseDecision =
  | {
      action: 'set_canonical';
      value: string;
      reason: string;
      confidence: number;
    }
  | {
      action: 'set_provisional';
      value: string;
      reason: string;
      confidence: number;
    }
  | {
      action: 'propose';
      value: string;
      reason: string;
      confidence: number;
    }
  | {
      action: 'conflict';
      value: string;
      reason: string;
      confidence: number;
    }
  | {
      action: 'ignore';
      reason: string;
      confidence: number;
    };

function dateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  const s = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function isCanonicalReleaseSource(sourceType: string): boolean {
  return CANONICAL_RELEASE_SOURCE_TYPES.has(sourceType);
}

/**
 * Decide how a newly discovered release-date claim should affect Chitrapata records.
 *
 * @param currentCanonical — Movie.verifiedReleaseDate (Chitrapata-owned)
 * @param currentProvisional — Movie.releaseDate (working / reported)
 */
export function decideReleaseDateUpdate(input: {
  claim: ReleaseDateClaim;
  currentCanonical?: string | Date | null;
  currentProvisional?: string | Date | null;
  supportingCanonicalClaims?: number;
}): CanonicalReleaseDecision {
  const claimed = dateOnly(input.claim.value);
  if (!claimed) {
    return { action: 'ignore', reason: 'Invalid or empty release date claim', confidence: 0 };
  }

  const weight = getSourceWeight(input.claim.sourceType);
  const canonical = dateOnly(input.currentCanonical ?? null);
  const provisional = dateOnly(input.currentProvisional ?? null);
  const isPrimary = isCanonicalReleaseSource(input.claim.sourceType) || input.claim.official === true;

  // Canonical already set
  if (canonical) {
    if (canonical === claimed) {
      return {
        action: 'ignore',
        reason: 'Claim matches Chitrapata canonical release date — store evidence only',
        confidence: weight,
      };
    }
    if (isPrimary && weight >= 0.95) {
      return {
        action: 'conflict',
        value: claimed,
        reason:
          'Primary/official source disagrees with Chitrapata canonical date — never silent overwrite',
        confidence: weight,
      };
    }
    return {
      action: 'propose',
      value: claimed,
      reason:
        'External evidence differs from Chitrapata canonical release date — editorial review required',
      confidence: weight,
    };
  }

  // No canonical yet — primary sources may establish it
  if (isPrimary && weight >= 0.95) {
    const support = input.supportingCanonicalClaims ?? 0;
    if (support >= 1 || weight >= 0.98) {
      return {
        action: 'set_canonical',
        value: claimed,
        reason: 'Primary/official source hierarchy establishes Chitrapata canonical release date',
        confidence: Math.min(1, weight + support * 0.02),
      };
    }
    return {
      action: 'propose',
      value: claimed,
      reason: 'Single primary claim — propose canonical until cross-checked',
      confidence: weight,
    };
  }

  // Evidence-only providers (TMDB, publications, …)
  if (!provisional) {
    return {
      action: 'set_provisional',
      value: claimed,
      reason:
        'Evidence provider supplies provisional releaseDate only — not Chitrapata canonical',
      confidence: weight,
    };
  }

  if (provisional === claimed) {
    return {
      action: 'ignore',
      reason: 'Claim matches existing provisional releaseDate — evidence only',
      confidence: weight,
    };
  }

  return {
    action: 'propose',
    value: claimed,
    reason:
      'Evidence provider disagrees with provisional releaseDate — propose update, do not auto-confirm',
    confidence: weight,
  };
}

/** Public/homepage “Released Today” must use canonical verified date only. */
export function qualifiesAsReleasedToday(movie: {
  verifiedReleaseDate?: Date | string | null;
  theatricalReleaseVerified?: boolean | null;
  industry?: string | null;
  language?: string | null;
}, todayYmd: string): boolean {
  if (movie.industry && movie.industry !== 'KANNADA_CINEMA' && movie.language !== 'kn') {
    return false;
  }
  if (!movie.theatricalReleaseVerified) return false;
  const canonical = dateOnly(movie.verifiedReleaseDate ?? null);
  return canonical === todayYmd;
}

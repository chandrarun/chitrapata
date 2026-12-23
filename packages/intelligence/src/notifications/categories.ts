import type { NotificationType } from '@prisma/client';

export const NOTIFICATION_TYPES = [
  'NEW_MOVIE',
  'MOVIE_DETAILS_UPDATED',
  'CAST_CREW_UPDATED',
  'RELEASE_DATE_UPDATED',
  'TRAILER_POSTER_RELEASED',
  'THEATRICAL_RELEASE_UPDATED',
  'OTT_RELEASE_UPDATED',
  'IMPORTANT_CINEMA_NEWS',
] as const satisfies readonly NotificationType[];

/** Fields that warrant MOVIE_DETAILS_UPDATED when applied. */
export const DETAILS_UPDATE_FIELDS = new Set([
  'synopsisEn',
  'synopsisKn',
  'runtimeMinutes',
  'imdbId',
  'tmdbId',
  'officialWebsite',
  'titleKn',
]);

/** Media fields → TRAILER_POSTER_RELEASED. */
export const MEDIA_UPDATE_FIELDS = new Set(['posterUrl', 'backdropUrl', 'trailerUrl']);

/** Insignificant — never notify alone. */
export const INSIGNIFICANT_FIELDS = new Set([
  'updatedAt',
  'createdAt',
  'isDemo',
  'confidence',
  'confidenceScore',
  'verificationStatus',
]);

export function buildDedupeKey(
  type: NotificationType,
  entityId: string,
  extra?: string | null,
): string {
  const base = `${type}:${entityId}`;
  if (extra && extra.trim()) return `${base}:${extra.trim()}`;
  return base;
}

export function mapChangedFieldsToType(fields: string[]): NotificationType | null {
  const meaningful = fields.filter((f) => !INSIGNIFICANT_FIELDS.has(f));
  if (meaningful.length === 0) return null;

  if (meaningful.some((f) => f === 'releaseDate' || f === 'verifiedReleaseDate')) {
    return 'RELEASE_DATE_UPDATED';
  }
  if (meaningful.some((f) => f === 'theatricalStatus' || f === 'theatricalReleaseVerified')) {
    return 'THEATRICAL_RELEASE_UPDATED';
  }
  if (meaningful.some((f) => f === 'ottStatus')) {
    return 'OTT_RELEASE_UPDATED';
  }
  if (meaningful.some((f) => MEDIA_UPDATE_FIELDS.has(f))) {
    return 'TRAILER_POSTER_RELEASED';
  }
  if (meaningful.some((f) => f === 'cast' || f === 'crew')) {
    return 'CAST_CREW_UPDATED';
  }
  if (meaningful.some((f) => DETAILS_UPDATE_FIELDS.has(f))) {
    return 'MOVIE_DETAILS_UPDATED';
  }
  return null;
}

export function notificationTitle(type: NotificationType, entityLabel: string): string {
  switch (type) {
    case 'NEW_MOVIE':
      return `New movie listed: ${entityLabel}`;
    case 'MOVIE_DETAILS_UPDATED':
      return `Movie details updated: ${entityLabel}`;
    case 'CAST_CREW_UPDATED':
      return `Cast/crew updated: ${entityLabel}`;
    case 'RELEASE_DATE_UPDATED':
      return `Release date updated: ${entityLabel}`;
    case 'TRAILER_POSTER_RELEASED':
      return `New poster or trailer: ${entityLabel}`;
    case 'THEATRICAL_RELEASE_UPDATED':
      return `Theatrical release updated: ${entityLabel}`;
    case 'OTT_RELEASE_UPDATED':
      return `OTT release updated: ${entityLabel}`;
    case 'IMPORTANT_CINEMA_NEWS':
      return `Cinema news: ${entityLabel}`;
    default:
      return entityLabel;
  }
}

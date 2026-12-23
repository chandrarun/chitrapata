import { normalizeText, similarity } from '../utils/normalize.js';

export type EntityMatchCandidate = {
  id: string;
  title: string;
  alternateTitles?: string[];
  tmdbId?: number | null;
  imdbId?: string | null;
  /** Optional release year — used to disambiguate same-title films. */
  year?: number | null;
};

export type EntityMatchResult = {
  matchedId: string | null;
  confidence: number;
  method: 'exact' | 'normalized' | 'external_id' | 'fuzzy' | 'none';
  requiresHumanReview: boolean;
};

const AUTO_MERGE_THRESHOLD = 0.92;
const REVIEW_THRESHOLD = 0.75;

function yearsCompatible(a?: number | null, b?: number | null): boolean {
  if (a == null || b == null) return true;
  return Math.abs(a - b) <= 1;
}

export function matchMovieEntity(
  incoming: {
    title: string;
    alternateTitles?: string[];
    tmdbId?: number | null;
    imdbId?: string | null;
    year?: number | null;
  },
  existing: EntityMatchCandidate[],
): EntityMatchResult {
  if (incoming.tmdbId != null) {
    const byTmdb = existing.find((e) => e.tmdbId === incoming.tmdbId);
    if (byTmdb) {
      return { matchedId: byTmdb.id, confidence: 1, method: 'external_id', requiresHumanReview: false };
    }
  }
  if (incoming.imdbId) {
    const byImdb = existing.find((e) => e.imdbId === incoming.imdbId);
    if (byImdb) {
      return { matchedId: byImdb.id, confidence: 1, method: 'external_id', requiresHumanReview: false };
    }
  }

  const incomingTitles = [incoming.title, ...(incoming.alternateTitles ?? [])]
    .map(normalizeText)
    .filter(Boolean);

  for (const e of existing) {
    if (!yearsCompatible(incoming.year, e.year)) continue;
    const titles = [e.title, ...(e.alternateTitles ?? [])].map(normalizeText);
    for (const it of incomingTitles) {
      if (titles.includes(it)) {
        return { matchedId: e.id, confidence: 0.98, method: 'normalized', requiresHumanReview: false };
      }
    }
  }

  let best: { id: string; score: number } | null = null;
  for (const e of existing) {
    if (!yearsCompatible(incoming.year, e.year)) continue;
    const titles = [e.title, ...(e.alternateTitles ?? [])];
    for (const it of [incoming.title, ...(incoming.alternateTitles ?? [])]) {
      for (const et of titles) {
        const score = similarity(it, et);
        if (!best || score > best.score) best = { id: e.id, score };
      }
    }
  }

  if (best && best.score >= AUTO_MERGE_THRESHOLD) {
    return {
      matchedId: best.id,
      confidence: best.score,
      method: 'fuzzy',
      requiresHumanReview: false,
    };
  }
  if (best && best.score >= REVIEW_THRESHOLD) {
    return {
      matchedId: best.id,
      confidence: best.score,
      method: 'fuzzy',
      requiresHumanReview: true,
    };
  }

  return { matchedId: null, confidence: best?.score ?? 0, method: 'none', requiresHumanReview: false };
}

export function matchPersonName(
  incoming: string,
  existing: { id: string; name: string; aliases?: string[] }[],
): EntityMatchResult {
  const n = normalizeText(incoming);
  for (const e of existing) {
    const names = [e.name, ...(e.aliases ?? [])].map(normalizeText);
    if (names.includes(n)) {
      return { matchedId: e.id, confidence: 0.98, method: 'normalized', requiresHumanReview: false };
    }
  }

  let best: { id: string; score: number } | null = null;
  for (const e of existing) {
    for (const name of [e.name, ...(e.aliases ?? [])]) {
      const score = similarity(incoming, name);
      if (!best || score > best.score) best = { id: e.id, score };
    }
  }

  if (best && best.score >= AUTO_MERGE_THRESHOLD) {
    return { matchedId: best.id, confidence: best.score, method: 'fuzzy', requiresHumanReview: false };
  }
  if (best && best.score >= REVIEW_THRESHOLD) {
    return { matchedId: best.id, confidence: best.score, method: 'fuzzy', requiresHumanReview: true };
  }
  return { matchedId: null, confidence: best?.score ?? 0, method: 'none', requiresHumanReview: false };
}

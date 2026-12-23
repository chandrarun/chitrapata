/**
 * Structured movie-title extraction — heuristic output is a candidate, not DB truth.
 * Validates candidates against article/page context (not a hardcoded film list).
 */

import {
  extractFilmTitleFromHeadline,
  isOfficialMediaReleaseHeadline,
  isProductionCommencementHeadline,
} from './google.js';
import type { ArticlePageEvidence } from './articlePage.js';

export type MovieContentType = 'movie' | 'series' | 'person' | 'news' | 'unknown';
export type MovieDevelopmentType =
  | 'announcement'
  | 'filming'
  | 'trailer'
  | 'theatrical_release'
  | 'ott_release'
  | 'review'
  | 'other';

export type MovieTitleExtraction = {
  candidateTitle: string | null;
  supportingEvidence: string[];
  evidenceUrl: string | null;
  extractionMethod: string;
  /** 0–1; create path should require adequate confidence + discriminator. */
  confidence: number;
  contentType: MovieContentType;
  developmentType: MovieDevelopmentType;
  extractedFields: {
    platform?: string | null;
    languageHint?: string | null;
  };
  decisionReason: string;
};

const GENERIC_NO_TITLE =
  /^(?:new\s+)?(?:kannada\s+|sandalwood\s+)?(?:movie|film)s?\s+(?:trailer|teaser|poster|song|review|news|update)s?\b/i;

const PLATFORM_AS_SUBJECT =
  /^(?:sun\s*nxt|netflix|amazon\s+prime|prime\s+video|disney\+|hotstar|zee5|aha|sony\s*liv|jio\s*cinema|ott)$/i;

function classifyDevelopment(text: string): MovieDevelopmentType {
  if (/\bott\b|streaming\s+on|now\s+streaming/i.test(text)) return 'ott_release';
  if (isOfficialMediaReleaseHeadline(text)) return 'trailer';
  if (isProductionCommencementHeadline(text)) return 'filming';
  if (/\brelease\s+date|theatrical|in\s+theatres?\b/i.test(text)) return 'theatrical_release';
  if (/\breview\b/i.test(text)) return 'review';
  if (/\bannounc/i.test(text)) return 'announcement';
  return 'other';
}

function extractPlatform(text: string): string | null {
  const m = text.match(
    /\b(?:streaming\s+on|now\s+on|on)\s+([A-Z][A-Za-z0-9+.\s]{1,30}?)(?:\s+from|\s+[-–|]|$)/,
  );
  return m?.[1]?.trim() || null;
}

function normalizeTitleKey(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9\u0c80-\u0cff]+/g, '');
}

/**
 * True when the candidate looks like platform/meta noise relative to the article context.
 * Context-sensitive — not a fixed “do not create these films” list.
 */
export function isRejectedTitleCandidate(candidate: string, context: string): boolean {
  const c = candidate.trim();
  if (!c) return true;
  if (PLATFORM_AS_SUBJECT.test(c)) return true;
  if (/^(?:release|date|streaming|review|trailer|teaser|poster|news|cinema|movie|film)$/i.test(c)) {
    return true;
  }
  // Language / filler phrases wrongly captured before “Movie Trailer”
  if (/^(?:new\s+)?(?:kannada|sandalwood|indian|latest|upcoming)(?:\s+cinema)?$/i.test(c)) {
    return true;
  }
  // Candidate only appears as the object of "streaming on / on / via"
  const esc = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(?:streaming\\s+on|now\\s+on|via)\\s+${esc}\\b`, 'i').test(context)) {
    return true;
  }
  // Entire headline is generic (no specific film identity)
  if (GENERIC_NO_TITLE.test(context.trim()) && !extractFilmTitleFromHeadline(context)) {
    return true;
  }
  return false;
}

export function emptyExtraction(reason: string, url?: string | null): MovieTitleExtraction {
  return {
    candidateTitle: null,
    supportingEvidence: [],
    evidenceUrl: url ?? null,
    extractionMethod: 'none',
    confidence: 0,
    contentType: 'news',
    developmentType: 'other',
    extractedFields: {},
    decisionReason: reason,
  };
}

/**
 * Build a structured title decision from headline (+ optional page evidence).
 */
export function extractMovieTitleDecision(input: {
  headline: string;
  summary?: string | null;
  sourceUrl?: string | null;
  page?: ArticlePageEvidence | null;
}): MovieTitleExtraction {
  const headline = (input.headline ?? '').trim();
  const summary = (input.summary ?? '').trim();
  const context = `${headline}\n${summary}`;
  const url = input.sourceUrl ?? input.page?.canonicalUrl ?? input.page?.url ?? null;
  const developmentType = classifyDevelopment(context);
  const platform = extractPlatform(context);

  if (!headline) {
    return emptyExtraction('empty headline', url);
  }

  // Generic “New Kannada Movie Trailer…” — never treat language/meta fluff as a title.
  if (GENERIC_NO_TITLE.test(headline)) {
    return {
      ...emptyExtraction('generic headline without identifiable film title', url),
      contentType: 'news',
      developmentType,
      extractionMethod: 'generic_reject',
      extractedFields: { platform },
    };
  }

  const evidence: string[] = [];
  let method = 'headline_heuristic';
  let title = extractFilmTitleFromHeadline(headline);
  if (title) evidence.push(`headline:${title}`);

  if (!title && summary) {
    title = extractFilmTitleFromHeadline(summary);
    if (title) {
      method = 'summary_heuristic';
      evidence.push(`summary:${title}`);
    }
  }

  const page = input.page;
  if (page?.fetchStatus === 'ok') {
    const pageTexts = [
      ...page.jsonLdMovieNames,
      page.ogTitle,
      page.pageTitle,
      page.jsonLdHeadline,
      page.metaDescription,
      page.ogDescription,
    ].filter(Boolean) as string[];

    for (const name of page.jsonLdMovieNames) {
      const cleaned = extractFilmTitleFromHeadline(name) ?? name.trim();
      if (cleaned && !isRejectedTitleCandidate(cleaned, context)) {
        if (!title) {
          title = cleaned;
          method = 'json_ld_movie';
        }
        evidence.push(`jsonld:${cleaned}`);
      }
    }

    for (const pt of [page.ogTitle, page.pageTitle, page.jsonLdHeadline]) {
      if (!pt) continue;
      const fromPage = extractFilmTitleFromHeadline(pt);
      if (!fromPage || isRejectedTitleCandidate(fromPage, pt)) continue;
      evidence.push(`page:${fromPage}`);
      if (!title) {
        title = fromPage;
        method = 'page_meta';
      } else if (normalizeTitleKey(fromPage) === normalizeTitleKey(title)) {
        method = `${method}+page_agree`;
      }
    }

    // Disagreement: page JSON-LD Movie name vs headline — prefer JSON-LD when headline looks like SEO meta
    if (
      page.jsonLdMovieNames[0] &&
      title &&
      normalizeTitleKey(page.jsonLdMovieNames[0]) !== normalizeTitleKey(title) &&
      /\bmovie\s+(?:ott|release\s+date)\b/i.test(headline)
    ) {
      const jl = page.jsonLdMovieNames[0]!.trim();
      if (!isRejectedTitleCandidate(jl, context)) {
        title = jl;
        method = 'json_ld_overrides_seo_headline';
        evidence.push(`prefer_jsonld:${jl}`);
      }
    }

    void pageTexts;
  } else if (page && page.fetchStatus !== 'ok') {
    evidence.push(`page_fetch:${page.fetchStatus}`);
  }

  if (!title) {
    return {
      candidateTitle: null,
      supportingEvidence: evidence,
      evidenceUrl: url,
      extractionMethod: method,
      confidence: 0,
      contentType: 'news',
      developmentType,
      extractedFields: { platform },
      decisionReason: 'no_confident_movie_title',
    };
  }

  if (isRejectedTitleCandidate(title, context)) {
    return {
      candidateTitle: null,
      supportingEvidence: evidence,
      evidenceUrl: url,
      extractionMethod: method,
      confidence: 0,
      contentType: 'news',
      developmentType,
      extractedFields: { platform },
      decisionReason: `rejected_candidate:${title}`,
    };
  }

  let confidence = 0.55;
  if (method.includes('page_agree') || method.includes('json_ld')) confidence = 0.82;
  else if (method === 'headline_heuristic') confidence = 0.68;
  else if (method === 'page_meta') confidence = 0.72;
  if (developmentType === 'filming' || developmentType === 'trailer' || developmentType === 'ott_release') {
    confidence = Math.min(0.9, confidence + 0.05);
  }
  if (evidence.length >= 2) confidence = Math.min(0.92, confidence + 0.08);

  return {
    candidateTitle: title,
    supportingEvidence: evidence,
    evidenceUrl: url,
    extractionMethod: method,
    confidence,
    contentType: 'movie',
    developmentType,
    extractedFields: {
      platform,
      languageHint: /kannada|ಕನ್ನಡ|sandalwood/i.test(context) ? 'kn' : null,
    },
    decisionReason: 'accepted_with_evidence',
  };
}

/** Minimum confidence to allow catalogue create when discriminators exist. */
export const MIN_CREATE_TITLE_CONFIDENCE = 0.55;

/**
 * Dry-run audit of PENDING_REVIEW movies that may have been created with
 * platform/meta noise titles. Never auto-deletes or merges — report only
 * (optional news re-link when a safer match exists).
 */

import type { PrismaClient } from '@prisma/client';
import { isRejectedTitleCandidate } from '../discovery/movieTitleExtraction.js';
import { extractFilmTitleFromHeadline } from '../discovery/google.js';
import { matchMovieEntity } from '../services/entityResolution.js';

export type PendingTitleAuditRow = {
  movieId: string;
  slug: string;
  titleEn: string;
  publicationStatus: string;
  linkedNewsCount: number;
  suspicionReasons: string[];
  proposedAction: 'KEEP' | 'REVIEW' | 'RELINK_NEWS' | 'FLAG_FOR_HUMAN';
  suggestedTitle: string | null;
  suggestedMatchMovieId: string | null;
  sampleHeadline: string | null;
};

export type PendingTitleAuditResult = {
  dryRun: boolean;
  scanned: number;
  flagged: number;
  relinked: number;
  rows: PendingTitleAuditRow[];
};

function suspicionReasonsFor(title: string, sampleHeadline: string | null): string[] {
  const reasons: string[] = [];
  const ctx = sampleHeadline ?? title;
  if (isRejectedTitleCandidate(title, ctx)) {
    reasons.push('title_rejected_by_context_rules');
  }
  if (/^(?:ott|release|streaming|trailer|teaser|poster|review|news)$/i.test(title.trim())) {
    reasons.push('title_equals_meta_or_platform_token');
  }
  // Extremely short only when also meta/noise — real acronyms (e.g. KGF) stay unflagged.
  if (title.trim().length <= 2) {
    reasons.push('title_too_short');
  }
  if (sampleHeadline) {
    const fromHeadline = extractFilmTitleFromHeadline(sampleHeadline);
    if (fromHeadline && fromHeadline.toLowerCase() !== title.toLowerCase()) {
      reasons.push(`headline_extract_differs:${fromHeadline}`);
    }
  }
  return reasons;
}

/**
 * Audit PENDING_REVIEW movies for suspicious titles.
 * dryRun=true (default): report only. dryRun=false: may re-link news to a better PUBLIC/PENDING match by suggested title; never deletes movies.
 */
export async function auditPendingMovieTitles(
  prisma: PrismaClient,
  opts?: { take?: number; dryRun?: boolean },
): Promise<PendingTitleAuditResult> {
  const take = Math.min(Math.max(opts?.take ?? 100, 1), 500);
  const dryRun = opts?.dryRun !== false;

  const pending = await prisma.movie.findMany({
    where: { publicationStatus: 'PENDING_REVIEW' },
    orderBy: { updatedAt: 'desc' },
    take,
    select: {
      id: true,
      slug: true,
      titleEn: true,
      publicationStatus: true,
      news: {
        take: 3,
        orderBy: { publishedAt: 'desc' },
        select: { id: true, headlineEn: true, sourceUrl: true },
      },
      _count: { select: { news: true } },
    },
  });

  const pool = await prisma.movie.findMany({
    select: {
      id: true,
      titleEn: true,
      titleKn: true,
      tmdbId: true,
      imdbId: true,
      year: true,
    },
    take: 8000,
  });
  const matchCandidates = pool.map((m) => ({
    id: m.id,
    title: m.titleEn,
    alternateTitles: m.titleKn ? [m.titleKn] : [],
    tmdbId: m.tmdbId,
    imdbId: m.imdbId,
    year: m.year,
  }));

  const rows: PendingTitleAuditRow[] = [];
  let relinked = 0;

  for (const movie of pending) {
    const sampleHeadline = movie.news[0]?.headlineEn ?? null;
    const reasons = suspicionReasonsFor(movie.titleEn, sampleHeadline);
    if (reasons.length === 0) continue;

    const suggestedTitle = sampleHeadline
      ? extractFilmTitleFromHeadline(sampleHeadline)
      : null;
    let suggestedMatchMovieId: string | null = null;
    if (suggestedTitle && suggestedTitle.toLowerCase() !== movie.titleEn.toLowerCase()) {
      const match = matchMovieEntity({ title: suggestedTitle }, matchCandidates);
      if (match.matchedId && match.matchedId !== movie.id && !match.requiresHumanReview) {
        suggestedMatchMovieId = match.matchedId;
      }
    }

    let proposedAction: PendingTitleAuditRow['proposedAction'] = 'FLAG_FOR_HUMAN';
    if (suggestedMatchMovieId) proposedAction = 'RELINK_NEWS';
    else if (suggestedTitle) proposedAction = 'REVIEW';
    else proposedAction = 'FLAG_FOR_HUMAN';

    if (!dryRun && suggestedMatchMovieId && movie.news.length > 0) {
      for (const n of movie.news) {
        await prisma.newsArticle.update({
          where: { id: n.id },
          data: { movieId: suggestedMatchMovieId },
        });
        relinked += 1;
      }
    }

    rows.push({
      movieId: movie.id,
      slug: movie.slug,
      titleEn: movie.titleEn,
      publicationStatus: movie.publicationStatus,
      linkedNewsCount: movie._count.news,
      suspicionReasons: reasons,
      proposedAction,
      suggestedTitle,
      suggestedMatchMovieId,
      sampleHeadline,
    });
  }

  return {
    dryRun,
    scanned: pending.length,
    flagged: rows.length,
    relinked,
    rows,
  };
}

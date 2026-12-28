/**
 * Catalogue discovery / enrichment phase for the News Agent.
 * Runs inside the same news run (no second scheduler). Cap: 25 candidates/run.
 * Creates use PENDING_REVIEW; match pool includes pending so monthly + news cannot double-create.
 */

import type { PrismaClient, SourceType } from '@prisma/client';
import { matchMovieEntity, matchPersonName } from '../services/entityResolution.js';
import { detectChanges, detectConflicts } from '../services/changeDetection.js';
import { canAutoApprove, evidenceHash, scoreConfidence } from '../services/confidence.js';
import { decideReleaseDateUpdate } from '../services/releaseDateAuthority.js';
import { extractEntitiesFromHeadline, type NewsRssItem } from '../discovery/news.js';
import {
  isOfficialMediaReleaseHeadline,
  isProductionCommencementHeadline,
} from '../discovery/google.js';
import { fetchArticlePageEvidence } from '../discovery/articlePage.js';
import {
  extractMovieTitleDecision,
  MIN_CREATE_TITLE_CONFIDENCE,
} from '../discovery/movieTitleExtraction.js';
import { slugify } from '../utils/normalize.js';
import { mapChangedFieldsToType } from '../notifications/categories.js';
import {
  emitNotification,
  mergeEmitResult,
  type NotificationEmitStats,
} from '../notifications/emit.js';

export const CATALOGUE_CANDIDATE_CAP = 25;

/** Explicit per-candidate catalogue outcome (news notify ≠ movie create). */
export type MovieCatalogueOutcome =
  | 'MOVIE_CREATED'
  | 'MOVIE_UPDATED'
  | 'MOVIE_UNCHANGED'
  | 'EXISTING_MOVIE_LINKED'
  | 'REVIEW_REQUIRED'
  | 'NO_MOVIE_ENTITY'
  | 'MOVIE_SKIPPED_NO_DISCRIMINATOR'
  | 'MOVIE_PROCESSING_FAILED';

export type DiscoveryCandidate = {
  title: string;
  year?: number | null;
  productionCompany?: string | null;
  keyPerson?: string | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  synopsisEn?: string | null;
  posterUrl?: string | null;
  releaseDate?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  sourceId?: string | null;
  sourceType?: string;
  /** Official trailer / teaser / poster announcement — create discriminator with title. */
  mediaReleaseSignal?: boolean;
  /** Begins/starts/wraps shooting, goes on floors — create discriminator with title. */
  productionCommencementSignal?: boolean;
  /** Structured extraction confidence 0–1 (optional; low values block create). */
  titleConfidence?: number | null;
  titleDecisionReason?: string | null;
  titleExtractionMethod?: string | null;
  personCredits?: Array<{
    name: string;
    role?: 'cast' | 'crew';
    character?: string | null;
    department?: string | null;
    tmdbId?: number | null;
    imdbId?: string | null;
  }>;
};

export type CatalogueOutcomeSample = {
  title: string;
  outcome: MovieCatalogueOutcome;
  movieId?: string | null;
  sourceUrl?: string | null;
  detail?: string;
};

export type CatalogueEnrichmentStats = {
  moviesDiscovered: number;
  moviesCreated: number;
  moviesEnriched: number;
  fieldsChanged: number;
  moviesSkipped: number;
  peopleLinked: number;
  peopleSkipped: number;
  conflictsDetected: number;
  updatesProposed: number;
  /** Compact outcome tallies for run diagnostics. */
  outcomes: Partial<Record<MovieCatalogueOutcome, number>>;
  outcomeSample: CatalogueOutcomeSample[];
};

export function emptyCatalogueStats(): CatalogueEnrichmentStats {
  return {
    moviesDiscovered: 0,
    moviesCreated: 0,
    moviesEnriched: 0,
    fieldsChanged: 0,
    moviesSkipped: 0,
    peopleLinked: 0,
    peopleSkipped: 0,
    conflictsDetected: 0,
    updatesProposed: 0,
    outcomes: {},
    outcomeSample: [],
  };
}

function recordOutcome(
  stats: CatalogueEnrichmentStats,
  sample: CatalogueOutcomeSample,
): void {
  stats.outcomes[sample.outcome] = (stats.outcomes[sample.outcome] ?? 0) + 1;
  if (stats.outcomeSample.length < 40) {
    stats.outcomeSample.push(sample);
  }
}

/**
 * Title plus ≥1 of: year, production company, key person, external ID,
 * official trailer/teaser/poster signal, or production-commencement signal.
 * Bare title-only still skips.
 */
export function hasCreateDiscriminator(candidate: {
  title?: string | null;
  year?: number | null;
  productionCompany?: string | null;
  keyPerson?: string | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  mediaReleaseSignal?: boolean | null;
  productionCommencementSignal?: boolean | null;
}): boolean {
  const title = (candidate.title ?? '').trim();
  if (!title) return false;
  if (candidate.year != null && Number.isFinite(candidate.year)) return true;
  if (candidate.productionCompany && candidate.productionCompany.trim()) return true;
  if (candidate.keyPerson && candidate.keyPerson.trim()) return true;
  if (candidate.tmdbId != null) return true;
  if (candidate.imdbId && candidate.imdbId.trim()) return true;
  if (candidate.mediaReleaseSignal) return true;
  if (candidate.productionCommencementSignal) return true;
  return false;
}

/** Name-only credit: bare name with no stronger identity signal. */
export function isNameOnlyPersonCredit(credit: {
  name?: string | null;
  tmdbId?: number | null;
  imdbId?: string | null;
}): boolean {
  const name = (credit.name ?? '').trim();
  if (!name) return true;
  if (credit.tmdbId != null) return false;
  if (credit.imdbId && credit.imdbId.trim()) return false;
  return true;
}

export function extractYearFromText(...parts: Array<string | null | undefined>): number | null {
  for (const part of parts) {
    if (!part) continue;
    const m = part.match(/\b(19|20)\d{2}\b/);
    if (m) {
      const y = Number(m[0]);
      if (y >= 1934 && y <= new Date().getFullYear() + 3) return y;
    }
  }
  return null;
}

function needsArticlePageFetch(headline: string): boolean {
  return (
    /\b(?:movie|film)\s+(?:ott|release\s+date|review)\b/i.test(headline) ||
    /\bstreaming\s+on\b/i.test(headline) ||
    !extractEntitiesFromHeadline(headline).filmTitle
  );
}

function candidateFromItem(
  item: NewsRssItem,
  page: Awaited<ReturnType<typeof fetchArticlePageEvidence>> | null,
): DiscoveryCandidate | null {
  const decision = extractMovieTitleDecision({
    headline: item.title,
    summary: item.summary,
    sourceUrl: item.link,
    page,
  });
  if (!decision.candidateTitle) return null;

  const entities = extractEntitiesFromHeadline(item.title, item.summary);
  const personNames = entities.personNames?.length
    ? entities.personNames
    : entities.personName
      ? [entities.personName]
      : [];
  const year = extractYearFromText(item.title, item.summary, page?.textExcerpt);
  const mediaReleaseSignal =
    isOfficialMediaReleaseHeadline(item.title) || decision.developmentType === 'trailer';
  const productionCommencementSignal =
    isProductionCommencementHeadline(item.title) || decision.developmentType === 'filming';

  return {
    title: decision.candidateTitle.trim(),
    year,
    keyPerson: personNames[0] ?? null,
    sourceUrl: page?.canonicalUrl ?? item.link,
    sourceName: item.sourceName,
    sourceType: 'NEWS_PUBLICATION',
    posterUrl: item.imageUrl,
    mediaReleaseSignal,
    productionCommencementSignal,
    titleConfidence: decision.confidence,
    titleDecisionReason: decision.decisionReason,
    titleExtractionMethod: decision.extractionMethod,
    personCredits: personNames.map((name) => ({ name, role: 'cast' as const })),
  };
}

/** Sync path (headline/summary only) — used by unit tests and callers without page fetch. */
export function extractDiscoveryCandidatesFromNewsItems(
  items: NewsRssItem[],
  cap = CATALOGUE_CANDIDATE_CAP,
): DiscoveryCandidate[] {
  const seen = new Set<string>();
  const out: DiscoveryCandidate[] = [];
  for (const item of items) {
    if (out.length >= cap) break;
    const c = candidateFromItem(item, null);
    if (!c) continue;
    const key = c.title.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

/**
 * Async path: fetch article pages when headline evidence is thin or SEO-meta shaped.
 * Page failures do not block news; they only reduce title confidence.
 */
export async function extractDiscoveryCandidatesFromNewsItemsAsync(
  items: NewsRssItem[],
  cap = CATALOGUE_CANDIDATE_CAP,
  opts?: { fetchPages?: boolean; pageConcurrency?: number },
): Promise<DiscoveryCandidate[]> {
  const fetchPages = opts?.fetchPages !== false;
  const concurrency = Math.min(Math.max(opts?.pageConcurrency ?? 3, 1), 5);
  const slice = items.slice(0, Math.max(cap * 2, cap));
  const seen = new Set<string>();
  const out: DiscoveryCandidate[] = [];

  for (let i = 0; i < slice.length && out.length < cap; i += concurrency) {
    const batch = slice.slice(i, i + concurrency);
    const pages = await Promise.all(
      batch.map(async (item) => {
        if (!fetchPages || !needsArticlePageFetch(item.title)) return null;
        try {
          return await fetchArticlePageEvidence(item.link);
        } catch {
          return null;
        }
      }),
    );
    for (let j = 0; j < batch.length && out.length < cap; j += 1) {
      const item = batch[j]!;
      const c = candidateFromItem(item, pages[j] ?? null);
      if (!c) continue;
      const key = c.title.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

/** Link news rows that share the candidate source URL to the catalogue movie (idempotent). */
async function linkNewsArticlesToMovie(
  prisma: PrismaClient,
  movieId: string,
  sourceUrl: string | null | undefined,
): Promise<number> {
  if (!sourceUrl?.trim()) return 0;
  const result = await prisma.newsArticle.updateMany({
    where: { sourceUrl, movieId: null },
    data: { movieId },
  });
  return result.count;
}

type MovieMatchRow = {
  id: string;
  titleEn: string;
  titleKn: string | null;
  tmdbId: number | null;
  imdbId: string | null;
  year: number | null;
  publicationStatus: string;
};

async function loadMovieMatchPool(prisma: PrismaClient): Promise<{
  rows: MovieMatchRow[];
  candidates: Array<{
    id: string;
    title: string;
    alternateTitles?: string[];
    tmdbId?: number | null;
    imdbId?: string | null;
    year?: number | null;
  }>;
}> {
  const rows = await prisma.movie.findMany({
    select: {
      id: true,
      titleEn: true,
      titleKn: true,
      tmdbId: true,
      imdbId: true,
      year: true,
      publicationStatus: true,
    },
    take: 8000,
  });
  const aliases = await prisma.entityAlias.findMany({
    where: { entityType: 'Movie', entityId: { in: rows.map((r) => r.id) } },
    select: { entityId: true, alias: true },
    take: 20_000,
  });
  const aliasByMovie = new Map<string, string[]>();
  for (const a of aliases) {
    const list = aliasByMovie.get(a.entityId) ?? [];
    list.push(a.alias);
    aliasByMovie.set(a.entityId, list);
  }
  const candidates = rows.map((m) => ({
    id: m.id,
    title: m.titleEn,
    alternateTitles: [
      ...(m.titleKn ? [m.titleKn] : []),
      ...(aliasByMovie.get(m.id) ?? []),
    ],
    tmdbId: m.tmdbId,
    imdbId: m.imdbId,
    year: m.year,
  }));
  return { rows, candidates };
}

async function uniqueMovieSlug(prisma: PrismaClient, title: string): Promise<string> {
  const slugBase = slugify(title) || `film-${Date.now()}`;
  let slug = slugBase.slice(0, 80);
  let n = 1;
  while (await prisma.movie.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugBase.slice(0, 70)}-${n}`;
  }
  return slug;
}

async function ensureNewsSource(
  prisma: PrismaClient,
  candidate: DiscoveryCandidate,
): Promise<{ id: string; type: SourceType; priority: number } | null> {
  if (candidate.sourceId) {
    const existing = await prisma.source.findUnique({ where: { id: candidate.sourceId } });
    if (existing) {
      return { id: existing.id, type: existing.type, priority: existing.priority };
    }
  }
  const name = (candidate.sourceName || 'News Publication').trim().slice(0, 120);
  let source = await prisma.source.findFirst({ where: { name } });
  if (!source) {
    try {
      const origin = candidate.sourceUrl ? new URL(candidate.sourceUrl).origin : 'https://news.google.com';
      source = await prisma.source.create({
        data: {
          name,
          url: origin,
          type: 'NEWS_PUBLICATION',
          priority: 4,
          reliability: 0.55,
          reliabilityScore: 0.55,
          official: false,
          verified: false,
          language: 'en',
          active: true,
          enabled: true,
          crawlAllowed: true,
        },
      });
    } catch {
      source = await prisma.source.findFirst({ where: { name } });
    }
  }
  return source
    ? { id: source.id, type: source.type, priority: source.priority }
    : null;
}

async function enrichMatchedMovie(
  prisma: PrismaClient,
  movieId: string,
  candidate: DiscoveryCandidate,
  source: { id: string; type: SourceType; priority: number } | null,
  stats: CatalogueEnrichmentStats,
  dryRun: boolean,
  notificationStats?: NotificationEmitStats,
  runKey?: string,
): Promise<void> {
  const movie = await prisma.movie.findUnique({ where: { id: movieId } });
  if (!movie) return;

  const sourceType = candidate.sourceType ?? source?.type ?? 'NEWS_PUBLICATION';
  const conf = scoreConfidence({ sourceType });

  const previous: Record<string, string | null> = {
    titleEn: movie.titleEn,
    releaseDate: movie.releaseDate?.toISOString().slice(0, 10) ?? null,
    posterUrl: movie.posterUrl,
    synopsisEn: movie.synopsisEn,
    imdbId: movie.imdbId,
    tmdbId: movie.tmdbId != null ? String(movie.tmdbId) : null,
  };
  const discoveredState: Record<string, string | null> = {
    titleEn: candidate.title,
    releaseDate: candidate.releaseDate ?? null,
    posterUrl: candidate.posterUrl ?? null,
    synopsisEn: candidate.synopsisEn ?? null,
    imdbId: candidate.imdbId ?? null,
    tmdbId: candidate.tmdbId != null ? String(candidate.tmdbId) : null,
  };

  const changes = detectChanges(previous, discoveredState);
  if (changes.length === 0 && !(candidate.personCredits?.length)) {
    stats.moviesSkipped += 1;
    return;
  }

  let enriched = false;
  const appliedFields: string[] = [];

  const claims = [
    {
      field: 'releaseDate',
      value: previous.releaseDate ?? '',
      sourceId: 'db',
      sourceName: 'Database',
    },
    ...(candidate.releaseDate
      ? [
          {
            field: 'releaseDate',
            value: candidate.releaseDate,
            sourceId: source?.id ?? 'news',
            sourceName: candidate.sourceName ?? 'News',
          },
        ]
      : []),
  ].filter((c) => c.value);

  const conflicts = detectConflicts(claims);
  const conflictFields = new Set(conflicts.map((c) => c.field));

  if (!dryRun) {
    for (const conflict of conflicts) {
      stats.conflictsDetected += 1;
      await prisma.conflict.create({
        data: {
          entityType: 'Movie',
          entityId: movieId,
          field: conflict.field,
          values: conflict.values,
          sources: conflict.values.map((v) => ({
            sourceId: v.sourceId,
            sourceName: v.sourceName,
          })),
          severity: conflict.severity,
          status: 'OPEN',
          sourceId: source?.id,
        },
      });
      await prisma.aIUpdate.create({
        data: {
          entityType: 'Movie',
          entityId: movieId,
          field: conflict.field,
          currentValue: previous[conflict.field] ?? null,
          proposedValue: conflict.values.map((v) => v.value).join(' | '),
          reason: 'Conflicting values across sources — never auto-approved.',
          confidenceScore: 0.5,
          status: 'CONFLICTED',
        },
      });
      stats.updatesProposed += 1;
      enriched = true;
    }
  }

  if (candidate.releaseDate && !conflictFields.has('releaseDate')) {
    const decision = decideReleaseDateUpdate({
      claim: {
        value: candidate.releaseDate,
        sourceType,
        sourceId: source?.id,
        sourceName: candidate.sourceName ?? 'News',
        sourceUrl: candidate.sourceUrl,
      },
      currentCanonical: movie.verifiedReleaseDate,
      currentProvisional: movie.releaseDate,
    });

    if (!dryRun) {
      await prisma.evidence.create({
        data: {
          entityType: 'Movie',
          entityId: movieId,
          fieldName: 'releaseDate',
          oldValue: previous.releaseDate,
          proposedValue: candidate.releaseDate,
          sourceId: source?.id,
          sourceUrl: candidate.sourceUrl,
          evidenceText: `${decision.reason} (${candidate.sourceName ?? 'News'})`,
          evidenceHash: evidenceHash({
            url: candidate.sourceUrl,
            field: 'releaseDate',
            value: candidate.releaseDate,
          }),
          sourcePriority: source?.priority ?? 4,
          confidenceScore: decision.confidence,
          verificationStatus:
            decision.action === 'set_canonical' || decision.action === 'set_provisional'
              ? 'CONFIRMED'
              : 'REPORTED',
        },
      });

      if (decision.action === 'set_provisional' || decision.action === 'set_canonical') {
        // Only auto-apply release on PUBLIC movies with authority decision; never invent.
        if (movie.publicationStatus === 'PUBLIC') {
          await prisma.movie.update({
            where: { id: movieId },
            data:
              decision.action === 'set_canonical'
                ? {
                    verifiedReleaseDate: new Date(candidate.releaseDate),
                    releaseDate: new Date(candidate.releaseDate),
                    theatricalReleaseVerified: true,
                  }
                : { releaseDate: new Date(candidate.releaseDate) },
          });
          stats.fieldsChanged += 1;
          appliedFields.push('releaseDate');
          enriched = true;
          await prisma.changeRecord.create({
            data: {
              entityType: 'Movie',
              entityId: movieId,
              field: 'releaseDate',
              oldValue: previous.releaseDate,
              newValue: candidate.releaseDate,
              status: 'APPLIED',
              sourceId: source?.id,
            },
          });
        } else {
          await prisma.aIUpdate.create({
            data: {
              entityType: 'Movie',
              entityId: movieId,
              field: 'releaseDate',
              currentValue: previous.releaseDate,
              proposedValue: candidate.releaseDate,
              reason: decision.reason,
              confidenceScore: decision.confidence,
              status: 'PENDING',
            },
          });
          stats.updatesProposed += 1;
          enriched = true;
        }
      } else if (decision.action === 'propose' || decision.action === 'conflict') {
        await prisma.aIUpdate.create({
          data: {
            entityType: 'Movie',
            entityId: movieId,
            field: 'releaseDate',
            currentValue: previous.releaseDate,
            proposedValue: candidate.releaseDate,
            reason: decision.reason,
            confidenceScore: decision.confidence,
            status: decision.action === 'conflict' ? 'CONFLICTED' : 'PENDING',
          },
        });
        stats.updatesProposed += 1;
        if (decision.action === 'conflict') stats.conflictsDetected += 1;
        enriched = true;
      }
    } else {
      enriched = true;
    }
  }

  for (const change of changes) {
    if (change.field === 'releaseDate') continue;
    if (change.field === 'titleEn') continue; // never overwrite canonical title from news
    const fillingEmpty = !previous[change.field];
    const auto =
      movie.publicationStatus === 'PUBLIC' &&
      canAutoApprove(change.field, conf, conflictFields.has(change.field), { fillingEmpty });

    if (dryRun) {
      enriched = true;
      if (auto) stats.fieldsChanged += 1;
      else stats.updatesProposed += 1;
      continue;
    }

    const evidence = await prisma.evidence.create({
      data: {
        entityType: 'Movie',
        entityId: movieId,
        fieldName: change.field,
        oldValue: change.oldValue,
        proposedValue: change.newValue,
        sourceId: source?.id,
        sourceUrl: candidate.sourceUrl,
        evidenceText: `News catalogue enrichment (${candidate.sourceName ?? 'News'})`,
        evidenceHash: evidenceHash({
          url: candidate.sourceUrl,
          field: change.field,
          value: change.newValue,
        }),
        sourcePriority: source?.priority ?? 4,
        confidenceScore: conf,
        verificationStatus: 'REPORTED',
      },
    });

    if (auto) {
      const data: Record<string, unknown> = {};
      if (change.field === 'tmdbId' && change.newValue) data.tmdbId = Number(change.newValue);
      else if (change.field === 'imdbId') data.imdbId = change.newValue;
      else if (change.field === 'posterUrl') data.posterUrl = change.newValue;
      else if (change.field === 'synopsisEn') data.synopsisEn = change.newValue;
      else if (change.field === 'backdropUrl') data.backdropUrl = change.newValue;
      else if (change.field === 'synopsisKn') data.synopsisKn = change.newValue;
      else if (change.field === 'officialWebsite') data.officialWebsite = change.newValue;
      else if (change.field === 'runtimeMinutes' && change.newValue) {
        data.runtimeMinutes = Number(change.newValue);
      }

      if (Object.keys(data).length > 0) {
        // Enrichment of PUBLIC must not force publicationStatus back to PENDING_REVIEW.
        await prisma.movie.update({ where: { id: movieId }, data });
        stats.fieldsChanged += 1;
        appliedFields.push(change.field);
        enriched = true;
        await prisma.changeRecord.create({
          data: {
            entityType: 'Movie',
            entityId: movieId,
            field: change.field,
            oldValue: change.oldValue,
            newValue: change.newValue,
            status: 'APPLIED',
            sourceId: source?.id,
          },
        });
      }
    } else {
      // Weaker / high-impact: propose only — never overwrite stronger verified values.
      await prisma.aIUpdate.create({
        data: {
          entityType: 'Movie',
          entityId: movieId,
          field: change.field,
          currentValue: change.oldValue,
          proposedValue: change.newValue,
          reason: `Catalogue enrichment from ${candidate.sourceName ?? 'news'} (confidence ${conf})`,
          confidenceScore: conf,
          status: 'PENDING',
          evidence: { connect: [{ id: evidence.id }] },
        },
      });
      stats.updatesProposed += 1;
      enriched = true;
    }
  }

  if (enriched) stats.moviesEnriched += 1;
  else stats.moviesSkipped += 1;

  // Notify only for meaningful applied fields — never for pending create (create path separate).
  if (!dryRun && notificationStats && appliedFields.length > 0) {
    const type = mapChangedFieldsToType(appliedFields);
    if (type) {
      const result = await emitNotification(prisma, {
        type,
        message: `${movie.titleEn}: ${appliedFields.join(', ')} updated from ${candidate.sourceName ?? 'news'}.`,
        entityType: 'MOVIE',
        entityId: movieId,
        entitySlug: movie.slug,
        entityLabel: movie.titleEn,
        imageUrl: movie.posterUrl ?? candidate.posterUrl,
        sourceUrl: candidate.sourceUrl,
        sourceName: candidate.sourceName,
        verificationStatus: 'REPORTED',
        dedupeExtra: runKey ?? appliedFields.slice().sort().join('+'),
        metadata: { fields: appliedFields },
      });
      mergeEmitResult(notificationStats, result);
    }
  }
}

async function linkPersonCredits(
  prisma: PrismaClient,
  movieId: string,
  credits: NonNullable<DiscoveryCandidate['personCredits']>,
  stats: CatalogueEnrichmentStats,
  dryRun: boolean,
): Promise<void> {
  const people = await prisma.person.findMany({
    select: { id: true, nameEn: true, nameKn: true, aliases: { select: { alias: true } } },
    take: 8000,
  });
  const personCandidates = people.map((p) => ({
    id: p.id,
    name: p.nameEn,
    aliases: [...(p.nameKn ? [p.nameKn] : []), ...p.aliases.map((a) => a.alias)],
  }));

  for (const credit of credits) {
    const name = (credit.name ?? '').trim();
    if (!name) {
      stats.peopleSkipped += 1;
      continue;
    }

    const match = matchPersonName(name, personCandidates);
    // Reliable match → link. Name-only with no match → skip (never create Person from bare name).
    if (!match.matchedId || match.requiresHumanReview) {
      stats.peopleSkipped += 1;
      continue;
    }

    if (dryRun) {
      stats.peopleLinked += 1;
      continue;
    }

    if (credit.role === 'crew') {
      const role = 'OTHER_TECHNICIAN' as const;
      const existingCrew = await prisma.movieCrew.findFirst({
        where: { movieId, personId: match.matchedId, role },
      });
      if (!existingCrew) {
        await prisma.movieCrew.create({
          data: {
            movieId,
            personId: match.matchedId,
            role,
            credit: credit.department ?? null,
          },
        });
      }
    } else {
      const existing = await prisma.movieCast.findFirst({
        where: { movieId, personId: match.matchedId },
      });
      if (!existing) {
        await prisma.movieCast.create({
          data: {
            movieId,
            personId: match.matchedId,
            character: credit.character ?? null,
            billing: 99,
          },
        });
      }
    }
    stats.peopleLinked += 1;
  }
}

export type RunCatalogueEnrichmentOptions = {
  dryRun?: boolean;
  /** Pre-built candidates; when omitted, extract from newsItems. */
  candidates?: DiscoveryCandidate[];
  newsItems?: NewsRssItem[];
  cap?: number;
  /** Shared emit counters (mutated in place). */
  notificationStats?: NotificationEmitStats;
  /** Optional run identity for grouped dedupe within one agent run. */
  runKey?: string;
  /** When extracting from newsItems, fetch article pages for thin/SEO headlines (default true). */
  fetchArticlePages?: boolean;
};

/**
 * Match-or-create / enrich catalogue from discovery candidates.
 * Match includes PENDING_REVIEW movies (shared uniqueness with monthly pipeline).
 */
export async function runCatalogueEnrichment(
  prisma: PrismaClient,
  opts: RunCatalogueEnrichmentOptions = {},
): Promise<CatalogueEnrichmentStats> {
  const dryRun = Boolean(opts.dryRun);
  const cap = opts.cap ?? CATALOGUE_CANDIDATE_CAP;
  const stats = emptyCatalogueStats();
  const notificationStats = opts.notificationStats;
  const runKey = opts.runKey ?? `catalogue-${Date.now()}`;

  const candidates = (
    opts.candidates ??
    (await extractDiscoveryCandidatesFromNewsItemsAsync(opts.newsItems ?? [], cap, {
      fetchPages: opts.fetchArticlePages !== false,
    }))
  ).slice(0, cap);
  stats.moviesDiscovered = candidates.length;

  const pool = await loadMovieMatchPool(prisma);
  let matchCandidates = pool.candidates;

  for (const candidate of candidates) {
    try {
      const match = matchMovieEntity(
        {
          title: candidate.title,
          tmdbId: candidate.tmdbId,
          imdbId: candidate.imdbId,
          year: candidate.year,
        },
        matchCandidates,
      );

      // Poster/trailer/casting about a matched film → enrich, never create another Movie.
      // Shared uniqueness: match includes PENDING_REVIEW so we never double-create.
      if (match.matchedId && !match.requiresHumanReview) {
        const source = await ensureNewsSource(prisma, candidate);
        const peopleBefore = stats.peopleLinked;
        const enrichedBefore = stats.moviesEnriched;
        await enrichMatchedMovie(
          prisma,
          match.matchedId,
          candidate,
          source,
          stats,
          dryRun,
          notificationStats,
          runKey,
        );
        if (candidate.personCredits?.length) {
          await linkPersonCredits(prisma, match.matchedId, candidate.personCredits, stats, dryRun);
        }
        if (!dryRun) {
          await linkNewsArticlesToMovie(prisma, match.matchedId, candidate.sourceUrl);
        }
        if (
          !dryRun &&
          notificationStats &&
          stats.peopleLinked > peopleBefore
        ) {
          const film = await prisma.movie.findUnique({
            where: { id: match.matchedId },
            select: { id: true, slug: true, titleEn: true, posterUrl: true },
          });
          if (film) {
            const result = await emitNotification(prisma, {
              type: 'CAST_CREW_UPDATED',
              message: `Cast/crew linked for ${film.titleEn}.`,
              entityType: 'MOVIE',
              entityId: film.id,
              entitySlug: film.slug,
              entityLabel: film.titleEn,
              imageUrl: film.posterUrl,
              sourceUrl: candidate.sourceUrl,
              sourceName: candidate.sourceName,
              verificationStatus: 'REPORTED',
              dedupeExtra: `${runKey}:cast`,
            });
            mergeEmitResult(notificationStats, result);
          }
        }
        const outcome: MovieCatalogueOutcome =
          stats.moviesEnriched > enrichedBefore
            ? 'MOVIE_UPDATED'
            : 'EXISTING_MOVIE_LINKED';
        recordOutcome(stats, {
          title: candidate.title,
          outcome,
          movieId: match.matchedId,
          sourceUrl: candidate.sourceUrl,
        });
        continue;
      }

      if (match.matchedId && match.requiresHumanReview) {
        stats.moviesSkipped += 1;
        recordOutcome(stats, {
          title: candidate.title,
          outcome: 'REVIEW_REQUIRED',
          movieId: match.matchedId,
          sourceUrl: candidate.sourceUrl,
          detail: 'ambiguous match',
        });
        continue;
      }

      // No match → create only with discriminator + adequate title confidence.
      if (!hasCreateDiscriminator(candidate)) {
        stats.moviesSkipped += 1;
        recordOutcome(stats, {
          title: candidate.title,
          outcome: 'MOVIE_SKIPPED_NO_DISCRIMINATOR',
          sourceUrl: candidate.sourceUrl,
          detail: candidate.titleDecisionReason ?? undefined,
        });
        continue;
      }

      if (
        candidate.titleConfidence != null &&
        candidate.titleConfidence < MIN_CREATE_TITLE_CONFIDENCE
      ) {
        stats.moviesSkipped += 1;
        recordOutcome(stats, {
          title: candidate.title,
          outcome: 'REVIEW_REQUIRED',
          sourceUrl: candidate.sourceUrl,
          detail: `low_title_confidence:${candidate.titleConfidence}`,
        });
        continue;
      }

      if (dryRun) {
        stats.moviesCreated += 1;
        recordOutcome(stats, {
          title: candidate.title,
          outcome: 'MOVIE_CREATED',
          sourceUrl: candidate.sourceUrl,
          detail: 'dry-run',
        });
        continue;
      }

      const source = await ensureNewsSource(prisma, candidate);
      const slug = await uniqueMovieSlug(prisma, candidate.title);
      // Shared uniqueness: create PENDING_REVIEW; match pool includes pending so restarts
      // and monthly intelligence cannot double-create the same identity.
      const created = await prisma.movie.create({
        data: {
          slug,
          titleEn: candidate.title.slice(0, 300),
          year: candidate.year ?? undefined,
          tmdbId: candidate.tmdbId ?? undefined,
          imdbId: candidate.imdbId ?? undefined,
          synopsisEn: candidate.synopsisEn ?? undefined,
          posterUrl: candidate.posterUrl ?? undefined,
          releaseDate: candidate.releaseDate ? new Date(candidate.releaseDate) : undefined,
          language: 'kn',
          industry: 'KANNADA_CINEMA',
          status:
            candidate.releaseDate && new Date(candidate.releaseDate).getTime() <= Date.now()
              ? 'RELEASED'
              : 'ANNOUNCED',
          verificationStatus: 'REPORTED',
          isDemo: false,
          publicationStatus: 'PENDING_REVIEW',
          confidenceScore: scoreConfidence({
            sourceType: candidate.sourceType ?? 'NEWS_PUBLICATION',
          }),
        },
      });
      stats.moviesCreated += 1;

      matchCandidates = [
        ...matchCandidates,
        {
          id: created.id,
          title: created.titleEn,
          alternateTitles: [],
          tmdbId: created.tmdbId,
          imdbId: created.imdbId,
          year: created.year,
        },
      ];

      await prisma.evidence.create({
        data: {
          entityType: 'Movie',
          entityId: created.id,
          fieldName: 'canonicalTitle',
          proposedValue: candidate.title,
          sourceId: source?.id,
          sourceUrl: candidate.sourceUrl,
          evidenceText: `Discovered via news catalogue phase (${candidate.sourceName ?? 'News'})`,
          evidenceHash: evidenceHash({
            url: candidate.sourceUrl,
            field: 'movie.create',
            value: candidate.title,
          }),
          sourcePriority: source?.priority ?? 4,
          confidenceScore: scoreConfidence({
            sourceType: candidate.sourceType ?? 'NEWS_PUBLICATION',
          }),
          verificationStatus: 'REPORTED',
        },
      });

      await prisma.entityAlias.upsert({
        where: {
          entityType_entityId_alias: {
            entityType: 'Movie',
            entityId: created.id,
            alias: candidate.title,
          },
        },
        create: {
          entityType: 'Movie',
          entityId: created.id,
          alias: candidate.title,
          sourceId: source?.id,
        },
        update: {},
      });

      if (candidate.personCredits?.length) {
        await linkPersonCredits(prisma, created.id, candidate.personCredits, stats, dryRun);
      }

      await linkNewsArticlesToMovie(prisma, created.id, candidate.sourceUrl);

      recordOutcome(stats, {
        title: candidate.title,
        outcome: 'MOVIE_CREATED',
        movieId: created.id,
        sourceUrl: candidate.sourceUrl,
      });
    } catch (e) {
      stats.moviesSkipped += 1;
      const msg = e instanceof Error ? e.message : String(e);
      recordOutcome(stats, {
        title: candidate.title,
        outcome: 'MOVIE_PROCESSING_FAILED',
        sourceUrl: candidate.sourceUrl,
        detail: msg.slice(0, 160),
      });
    }
  }

  return stats;
}

export type CatalogueBackfillOptions = {
  /** Max news rows to consider this invocation (bounded). Default 50. */
  take?: number;
  /** Resume cursor: only articles with createdAt strictly before this ISO/date. */
  before?: Date | string | null;
  dryRun?: boolean;
  /**
   * When true, allow catalogue notifications (NEW_MOVIE / field updates).
   * Default false — historical backfill must not spam IMPORTANT_CINEMA_NEWS or dup notifies.
   */
  emitNotifications?: boolean;
};

export type CatalogueBackfillResult = {
  scanned: number;
  withFilmEntity: number;
  withoutFilmEntity: number;
  catalogue: CatalogueEnrichmentStats;
  nextBefore: string | null;
  dryRun: boolean;
};

/**
 * Idempotent bounded backfill: re-run shared extract→match/create for historical news
 * that never completed catalogue linking (movieId null). Does not block the recurring agent.
 */
export async function backfillCatalogueFromNews(
  prisma: PrismaClient,
  opts: CatalogueBackfillOptions = {},
): Promise<CatalogueBackfillResult> {
  const take = Math.min(Math.max(opts.take ?? 50, 1), 200);
  const dryRun = Boolean(opts.dryRun);
  const before = opts.before
    ? opts.before instanceof Date
      ? opts.before
      : new Date(opts.before)
    : null;

  const articles = await prisma.newsArticle.findMany({
    where: {
      movieId: null,
      ...(before && !Number.isNaN(before.getTime())
        ? { createdAt: { lt: before } }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      headlineEn: true,
      summaryEn: true,
      sourceUrl: true,
      imageUrl: true,
      createdAt: true,
      source: { select: { name: true } },
    },
  });

  const newsItems: NewsRssItem[] = articles.map((a) => ({
    feedId: 'backfill',
    title: a.headlineEn,
    link: a.sourceUrl ?? `backfill://${a.id}`,
    summary: a.summaryEn,
    publishedAt: null,
    sourceName: a.source?.name ?? 'Backfill',
    imageUrl: a.imageUrl,
  }));

  let withFilmEntity = 0;
  let withoutFilmEntity = 0;
  for (const item of newsItems) {
    const entities = extractEntitiesFromHeadline(item.title, item.summary);
    if (entities.filmTitle) withFilmEntity += 1;
    else withoutFilmEntity += 1;
  }

  const notificationStats = opts.emitNotifications
    ? { notificationsCreated: 0, notificationsSkipped: 0, notificationsFailed: 0 }
    : undefined;

  const catalogue = await runCatalogueEnrichment(prisma, {
    dryRun,
    newsItems,
    cap: take,
    notificationStats,
    runKey: `backfill-${Date.now()}`,
  });

  for (const item of newsItems) {
    const entities = extractEntitiesFromHeadline(item.title, item.summary);
    if (!entities.filmTitle) {
      recordOutcome(catalogue, {
        title: item.title.slice(0, 80),
        outcome: 'NO_MOVIE_ENTITY',
        sourceUrl: item.link,
      });
    }
  }

  const oldest = articles[articles.length - 1]?.createdAt ?? null;
  return {
    scanned: articles.length,
    withFilmEntity,
    withoutFilmEntity,
    catalogue,
    nextBefore: oldest ? oldest.toISOString() : null,
    dryRun,
  };
}

export function applyPublicationAction(
  current: 'PUBLIC' | 'PENDING_REVIEW' | 'REJECTED',
  action: 'approve' | 'reject',
): { ok: true; next: 'PUBLIC' | 'REJECTED' } | { ok: false; error: string } {
  if (action !== 'approve' && action !== 'reject') {
    return { ok: false, error: 'Invalid action' };
  }
  if (current !== 'PENDING_REVIEW') {
    return { ok: false, error: 'Movie is not pending review' };
  }
  return { ok: true, next: action === 'approve' ? 'PUBLIC' : 'REJECTED' };
}

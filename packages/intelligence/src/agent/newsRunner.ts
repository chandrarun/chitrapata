/**
 * Chitrapata News Agent
 *
 * Pipeline:
 *   C2A / Chitrapata starts
 *     → News Agent starts
 *     → Collect sources
 *     → Fetch latest articles/posts
 *     → Extract Kannada cinema news
 *     → Identify movie/person
 *     → Check duplicate
 *     → Verify source
 *     → Save/update Postgres (NewsArticle)
 *     → Frontend reads via /api/news
 *
 * Note: Canonical store is PostgreSQL via Prisma — not MongoDB.
 */

import type { NewsCategory, PrismaClient, Source } from '@prisma/client';
import { matchMovieEntity, matchPersonName } from '../services/entityResolution.js';
import { slugify, normalizeText } from '../utils/normalize.js';
import {
  classifyNewsCategory,
  collectKannadaNewsItems,
  defaultNewsFeedSources,
  extractEntitiesFromHeadline,
  newsHeadlineKey,
  type NewsRssItem,
} from '../discovery/news.js';
import {
  emptyCatalogueStats,
  runCatalogueEnrichment,
  type CatalogueEnrichmentStats,
} from './catalogueEnrichment.js';
import {
  drainNotificationOutbox,
  emitNotification,
  emptyNotificationEmitStats,
  mergeEmitResult,
  type NotificationEmitStats,
} from '../notifications/emit.js';

export type NewsAgentOptions = {
  dryRun?: boolean;
  limit?: number;
  maxPerSource?: number;
  /** Skip catalogue phase (tests / news-only). Default: run catalogue. */
  skipCatalogue?: boolean;
};

export type NewsAgentStats = {
  sourcesCollected: number;
  fetched: number;
  extracted: number;
  linkedMovie: number;
  linkedPerson: number;
  duplicates: number;
  rejectedSource: number;
  created: number;
  updated: number;
  errors: string[];
  catalogue: CatalogueEnrichmentStats;
  notifications: NotificationEmitStats;
};

const TRUSTED_SOURCE_HINTS = [
  'cinema express',
  'the hindu',
  'times of india',
  'deccan herald',
  'filmibeat',
  'indian express',
  'hindustan times',
  'news18',
  'india today',
  'bangalore mirror',
  'vijay karnataka',
  'prajavani',
  'udayavani',
  'google news',
];

function parseDate(raw: string | null): Date {
  if (!raw) return new Date();
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

async function uniqueNewsSlug(prisma: PrismaClient, base: string): Promise<string> {
  let slug = slugify(base) || `news-${Date.now()}`;
  slug = slug.slice(0, 80);
  let n = 0;
  while (await prisma.newsArticle.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base).slice(0, 70)}-${n}`;
  }
  return slug;
}

/**
 * Verify / upsert a publication source from an RSS item.
 * Returns null when the source should not be trusted for auto-save.
 */
export async function verifyNewsSource(
  prisma: PrismaClient,
  item: NewsRssItem,
): Promise<{ source: Source; accepted: boolean; reason: string }> {
  const name = (item.sourceName || 'Google News').trim().slice(0, 120) || 'Google News';
  const hint = normalizeText(name);
  const trusted = TRUSTED_SOURCE_HINTS.some((t) => hint.includes(normalizeText(t))) || item.feedId.startsWith('google');

  let source = await prisma.source.findFirst({ where: { name } });
  if (!source) {
    source = await prisma.source.create({
      data: {
        name,
        url: item.link ? new URL(item.link).origin : 'https://news.google.com',
        type: 'NEWS_PUBLICATION',
        priority: trusted ? 4 : 6,
        reliability: trusted ? 0.55 : 0.35,
        reliabilityScore: trusted ? 0.55 : 0.35,
        official: false,
        verified: trusted,
        language: /ಕನ್ನಡ|kannada/i.test(name) ? 'kn' : 'en',
        active: true,
        enabled: true,
        crawlAllowed: true,
        lastCheckedAt: new Date(),
        lastSuccessAt: trusted ? new Date() : undefined,
      },
    });
  } else {
    source = await prisma.source.update({
      where: { id: source.id },
      data: {
        lastCheckedAt: new Date(),
        ...(trusted && !source.verified ? { verified: true } : {}),
        lastSuccessAt: new Date(),
        active: true,
        enabled: true,
      },
    });
  }

  // Soft reject: inactive or explicitly disabled sources
  if (!source.active || !source.enabled) {
    return { source, accepted: false, reason: 'source_disabled' };
  }
  // Very low reliability without trust hint → still accept Google News aggregations
  if (!trusted && source.reliabilityScore < 0.25) {
    return { source, accepted: false, reason: 'low_reliability' };
  }

  return { source, accepted: true, reason: trusted ? 'trusted' : 'accepted' };
}

async function findDuplicate(
  prisma: PrismaClient,
  item: NewsRssItem,
): Promise<{ id: string; slug: string } | null> {
  if (item.link) {
    const byUrl = await prisma.newsArticle.findFirst({
      where: { sourceUrl: item.link },
      select: { id: true, slug: true },
    });
    if (byUrl) return byUrl;
  }
  const key = newsHeadlineKey(item.title);
  if (!key) return null;
  // Same-day near-duplicate headlines
  const recent = await prisma.newsArticle.findMany({
    where: {
      publishedAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
      isDemo: false,
    },
    select: { id: true, slug: true, headlineEn: true },
    take: 200,
    orderBy: { publishedAt: 'desc' },
  });
  const hit = recent.find((r) => newsHeadlineKey(r.headlineEn) === key);
  return hit ? { id: hit.id, slug: hit.slug } : null;
}

export async function runNewsAgent(
  prisma: PrismaClient,
  opts: NewsAgentOptions = {},
): Promise<{ stats: NewsAgentStats; sample: { title: string; action: string }[] }> {
  const dryRun = Boolean(opts.dryRun);
  const stats: NewsAgentStats = {
    sourcesCollected: 0,
    fetched: 0,
    extracted: 0,
    linkedMovie: 0,
    linkedPerson: 0,
    duplicates: 0,
    rejectedSource: 0,
    created: 0,
    updated: 0,
    errors: [],
    catalogue: emptyCatalogueStats(),
    notifications: emptyNotificationEmitStats(),
  };
  const sample: { title: string; action: string }[] = [];

  // 1–2. Collect sources + fetch
  const sources = defaultNewsFeedSources();
  stats.sourcesCollected = sources.length;
  const collected = await collectKannadaNewsItems({
    sources,
    maxPerSource: opts.maxPerSource ?? 20,
  });
  stats.errors.push(...collected.errors);
  stats.fetched = collected.items.length;

  // 3. Extract Kannada cinema news (already filtered in collect)
  let items = collected.items;
  stats.extracted = items.length;
  if (opts.limit != null) items = items.slice(0, opts.limit);

  // Catalog snapshots for entity ID
  const [movies, people] = await Promise.all([
    prisma.movie.findMany({
      select: {
        id: true,
        titleEn: true,
        titleKn: true,
        tmdbId: true,
        imdbId: true,
        posterUrl: true,
        year: true,
      },
      take: 8000,
    }),
    prisma.person.findMany({
      select: { id: true, nameEn: true, nameKn: true, aliases: { select: { alias: true } } },
      take: 8000,
    }),
  ]);

  const movieCandidates = movies.map((m) => ({
    id: m.id,
    title: m.titleEn,
    alternateTitles: m.titleKn ? [m.titleKn] : [],
    tmdbId: m.tmdbId,
    imdbId: m.imdbId,
    year: m.year,
  }));
  const personCandidates = people.map((p) => ({
    id: p.id,
    name: p.nameEn,
    aliases: [
      ...(p.nameKn ? [p.nameKn] : []),
      ...p.aliases.map((a) => a.alias),
    ],
  }));

  for (const item of items) {
    try {
      // 4. Identify movie / person
      const entities = extractEntitiesFromHeadline(item.title, item.summary);
      let movieId: string | null = null;
      let personId: string | null = null;
      let imageUrl = item.imageUrl;

      if (entities.filmTitle) {
        const m = matchMovieEntity({ title: entities.filmTitle }, movieCandidates);
        if (m.matchedId && !m.requiresHumanReview) {
          movieId = m.matchedId;
          stats.linkedMovie += 1;
          const film = movies.find((x) => x.id === movieId);
          if (!imageUrl && film?.posterUrl) imageUrl = film.posterUrl;
        }
      }
      if (entities.personName) {
        const p = matchPersonName(entities.personName, personCandidates);
        if (p.matchedId && !p.requiresHumanReview) {
          personId = p.matchedId;
          stats.linkedPerson += 1;
        }
      }

      // 5. Duplicate check
      const dup = await findDuplicate(prisma, item);
      if (dup) {
        stats.duplicates += 1;
        if (!dryRun && (movieId || personId || imageUrl)) {
          await prisma.newsArticle.update({
            where: { id: dup.id },
            data: {
              ...(movieId ? { movieId } : {}),
              ...(imageUrl ? { imageUrl } : {}),
              isDemo: false,
            },
          });
          if (personId) {
            await prisma.newsArticlePerson.upsert({
              where: { newsId_personId: { newsId: dup.id, personId } },
              create: { newsId: dup.id, personId },
              update: {},
            });
          }
          stats.updated += 1;
          sample.push({ title: item.title, action: 'update-dup' });
        } else {
          sample.push({ title: item.title, action: 'skip-dup' });
        }
        continue;
      }

      // 6. Verify source
      const verified = await verifyNewsSource(prisma, item);
      if (!verified.accepted) {
        stats.rejectedSource += 1;
        sample.push({ title: item.title, action: `reject:${verified.reason}` });
        continue;
      }

      // 7. Save / update
      const category: NewsCategory = classifyNewsCategory(item.title, item.summary);
      const publishedAt = parseDate(item.publishedAt);

      if (dryRun) {
        stats.created += 1;
        sample.push({
          title: item.title,
          action: `dry-create[${category}] movie=${movieId ? 'y' : 'n'} person=${personId ? 'y' : 'n'}`,
        });
        continue;
      }

      const slug = await uniqueNewsSlug(prisma, item.title);
      const article = await prisma.newsArticle.create({
        data: {
          slug,
          headlineEn: item.title.slice(0, 400),
          summaryEn: item.summary?.slice(0, 2000) || null,
          imageUrl,
          category,
          publishedAt,
          sourceId: verified.source.id,
          sourceUrl: item.link,
          movieId,
          featured: false,
          isDemo: false,
          ...(personId
            ? { people: { create: [{ personId }] } }
            : {}),
        },
      });
      stats.created += 1;
      sample.push({ title: item.title, action: `create:${slug}` });

      // Trusted/accepted source + successful create → IMPORTANT_CINEMA_NEWS (not duplicates/rejects).
      const emitResult = await emitNotification(prisma, {
        type: 'IMPORTANT_CINEMA_NEWS',
        message: article.headlineEn,
        entityType: 'NEWS',
        entityId: article.id,
        entitySlug: article.slug,
        entityLabel: article.headlineEn.slice(0, 120),
        imageUrl: article.imageUrl,
        sourceUrl: item.link,
        sourceName: verified.source.name,
        verificationStatus: verified.source.verified ? 'CONFIRMED' : 'REPORTED',
      });
      mergeEmitResult(stats.notifications, emitResult);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      stats.errors.push(`${item.title.slice(0, 60)}: ${msg.slice(0, 120)}`);
    }
  }

  // Catalogue discovery/enrichment phase (same run; no second scheduler). Cap 25.
  if (!opts.skipCatalogue) {
    try {
      stats.catalogue = await runCatalogueEnrichment(prisma, {
        dryRun,
        newsItems: items,
        notificationStats: stats.notifications,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      stats.errors.push(`catalogue: ${msg.slice(0, 200)}`);
    }
  }

  // Piggyback outbox drain — no second scheduler.
  try {
    const drained = await drainNotificationOutbox(prisma);
    stats.notifications.notificationsCreated += drained.notificationsCreated;
    stats.notifications.notificationsSkipped += drained.notificationsSkipped;
    stats.notifications.notificationsFailed += drained.notificationsFailed;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    stats.errors.push(`notifications-outbox: ${msg.slice(0, 120)}`);
  }

  return { stats, sample: sample.slice(0, 40) };
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasCreateDiscriminator,
  isNameOnlyPersonCredit,
  extractDiscoveryCandidatesFromNewsItems,
  CATALOGUE_CANDIDATE_CAP,
  applyPublicationAction,
  emptyCatalogueStats,
  runCatalogueEnrichment,
  backfillCatalogueFromNews,
  type DiscoveryCandidate,
} from './catalogueEnrichment.js';
import { mapStatsToRunCounters } from './newsScheduler.js';
import type { NewsAgentStats } from './newsRunner.js';
import type { NewsRssItem } from '../discovery/news.js';

describe('hasCreateDiscriminator', () => {
  it('rejects title-only', () => {
    assert.equal(hasCreateDiscriminator({ title: 'Kantara' }), false);
  });

  it('accepts title + year', () => {
    assert.equal(hasCreateDiscriminator({ title: 'Kantara', year: 2022 }), true);
  });

  it('accepts title + key person', () => {
    assert.equal(hasCreateDiscriminator({ title: 'Kantara', keyPerson: 'Rishab Shetty' }), true);
  });

  it('accepts title + external id', () => {
    assert.equal(hasCreateDiscriminator({ title: 'Kantara', tmdbId: 123 }), true);
    assert.equal(hasCreateDiscriminator({ title: 'Kantara', imdbId: 'tt123' }), true);
  });

  it('accepts title + production company', () => {
    assert.equal(
      hasCreateDiscriminator({ title: 'Kantara', productionCompany: 'Hombale Films' }),
      true,
    );
  });

  it('accepts title + official media release signal', () => {
    assert.equal(
      hasCreateDiscriminator({ title: 'Sankeerthana', mediaReleaseSignal: true }),
      true,
    );
  });

  it('still rejects title-only when mediaReleaseSignal is false', () => {
    assert.equal(
      hasCreateDiscriminator({ title: 'Sankeerthana', mediaReleaseSignal: false }),
      false,
    );
  });

  it('accepts title + production commencement signal', () => {
    assert.equal(
      hasCreateDiscriminator({
        title: 'A For Anand',
        productionCommencementSignal: true,
      }),
      true,
    );
  });
});

describe('isNameOnlyPersonCredit', () => {
  it('treats bare name as name-only', () => {
    assert.equal(isNameOnlyPersonCredit({ name: 'Common Name' }), true);
  });

  it('treats credit with external id as not name-only', () => {
    assert.equal(isNameOnlyPersonCredit({ name: 'Actor', tmdbId: 1 }), false);
    assert.equal(isNameOnlyPersonCredit({ name: 'Actor', imdbId: 'nm1' }), false);
  });
});

describe('extractDiscoveryCandidatesFromNewsItems — 25 cap', () => {
  it('processes at most 25 candidates', () => {
    const items: NewsRssItem[] = Array.from({ length: 40 }, (_, i) => ({
      feedId: 't',
      title: `Film Title ${i} shooting wrap in Karnataka 2026`,
      link: `https://example.com/${i}`,
      summary: `Kannada cinema Film Title ${i} wraps shoot`,
      publishedAt: null,
      sourceName: 'Test',
      imageUrl: null,
    }));
    const candidates = extractDiscoveryCandidatesFromNewsItems(items, CATALOGUE_CANDIDATE_CAP);
    assert.ok(candidates.length <= CATALOGUE_CANDIDATE_CAP);
  });

  it('sets mediaReleaseSignal and title from Official Trailer headlines', () => {
    const items: NewsRssItem[] = [
      {
        feedId: 'toi',
        title: 'Sankeerthana - Official Trailer | Kannada Movie News - The Times of India',
        link: 'https://example.com/sankeerthana-trailer',
        summary: null,
        publishedAt: null,
        sourceName: 'TOI',
        imageUrl: null,
      },
    ];
    const candidates = extractDiscoveryCandidatesFromNewsItems(items, CATALOGUE_CANDIDATE_CAP);
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0]!.title, 'Sankeerthana');
    assert.equal(candidates[0]!.mediaReleaseSignal, true);
  });

  it('extracts film + key people from person-led shooting headlines (not the person as title)', () => {
    const items: NewsRssItem[] = [
      {
        feedId: 'toi',
        title:
          "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
        link: 'https://example.com/a-for-anand',
        summary: null,
        publishedAt: null,
        sourceName: 'TOI',
        imageUrl: null,
      },
    ];
    const candidates = extractDiscoveryCandidatesFromNewsItems(items, CATALOGUE_CANDIDATE_CAP);
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0]!.title, 'A For Anand');
    assert.notEqual(candidates[0]!.title, 'Raveena Tandon');
    assert.equal(candidates[0]!.productionCommencementSignal, true);
    assert.ok(candidates[0]!.keyPerson);
    assert.ok(
      hasCreateDiscriminator(candidates[0]!),
      'title + person or production signal must pass create gate',
    );
  });
});

describe('applyPublicationAction', () => {
  it('approves pending to PUBLIC', () => {
    const r = applyPublicationAction('PENDING_REVIEW', 'approve');
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.next, 'PUBLIC');
  });

  it('rejects pending to REJECTED', () => {
    const r = applyPublicationAction('PENDING_REVIEW', 'reject');
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.next, 'REJECTED');
  });

  it('rejects action on non-pending', () => {
    const r = applyPublicationAction('PUBLIC', 'approve');
    assert.equal(r.ok, false);
  });
});

describe('mapStatsToRunCounters catalogue fields', () => {
  it('maps catalogue counters onto NewsAgentRun fields', () => {
    const stats: NewsAgentStats = {
      sourcesCollected: 2,
      fetched: 5,
      extracted: 5,
      linkedMovie: 1,
      linkedPerson: 0,
      duplicates: 1,
      rejectedSource: 0,
      created: 3,
      updated: 0,
      errors: [],
      catalogue: {
        ...emptyCatalogueStats(),
        moviesDiscovered: 12,
        moviesCreated: 1,
        moviesEnriched: 3,
        fieldsChanged: 5,
        moviesSkipped: 2,
        peopleLinked: 1,
        peopleSkipped: 4,
        conflictsDetected: 0,
        updatesProposed: 2,
      },
      notifications: {
        notificationsCreated: 2,
        notificationsSkipped: 1,
        notificationsFailed: 0,
      },
    };
    const counters = mapStatsToRunCounters(stats, [
      {
        sourceName: 'feed-1',
        status: 'SUCCESS',
        startedAt: new Date().toISOString(),
        itemsFetched: 5,
        itemsProcessed: 5,
      },
    ]);
    assert.equal(counters.moviesDiscovered, 12);
    assert.equal(counters.moviesCreated, 1);
    assert.equal(counters.moviesEnriched, 3);
    assert.equal(counters.fieldsChanged, 5);
    assert.equal(counters.moviesSkipped, 2);
    assert.equal(counters.peopleLinked, 1);
    assert.equal(counters.peopleSkipped, 4);
    assert.equal(counters.updatesProposed, 2);
    assert.equal(counters.notificationsCreated, 2);
    assert.equal(counters.notificationsSkipped, 1);
  });
});

/** In-memory prisma stubs for create-once / enrich / people paths. */
function makePrismaMock(seed?: {
  movies?: Array<Record<string, unknown>>;
  people?: Array<Record<string, unknown>>;
  news?: Array<Record<string, unknown>>;
}) {
  const movies = [...(seed?.movies ?? [])] as Array<Record<string, unknown>>;
  const people = [...(seed?.people ?? [])] as Array<Record<string, unknown>>;
  const evidence: unknown[] = [];
  const aiUpdates: unknown[] = [];
  const conflicts: unknown[] = [];
  const changeRecords: unknown[] = [];
  const casts: unknown[] = [];
  const aliases: unknown[] = [];
  const newsArticles: Array<Record<string, unknown>> = [
    ...(seed?.news ?? []),
  ];

  const prisma = {
    newsArticle: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { sourceUrl?: string; movieId?: null };
        data: { movieId: string };
      }) => {
        let count = 0;
        for (const row of newsArticles) {
          if (where.sourceUrl != null && row.sourceUrl !== where.sourceUrl) continue;
          if (where.movieId === null && row.movieId != null) continue;
          row.movieId = data.movieId;
          count += 1;
        }
        return { count };
      },
      findMany: async () => newsArticles,
    },
    movie: {
      findMany: async () => movies,
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        if (where.id) return movies.find((m) => m.id === where.id) ?? null;
        if (where.slug) return movies.find((m) => m.slug === where.slug) ?? null;
        return null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `m-${movies.length + 1}`, ...data };
        movies.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = movies.findIndex((m) => m.id === where.id);
        if (idx < 0) throw new Error('missing');
        movies[idx] = { ...movies[idx], ...data };
        return movies[idx];
      },
    },
    person: {
      findMany: async () =>
        people.map((p) => ({
          ...p,
          aliases: (p.aliases as { alias: string }[]) ?? [],
        })),
    },
    entityAlias: {
      findMany: async () => aliases,
      upsert: async () => ({}),
    },
    source: {
      findUnique: async () => null,
      findFirst: async () => ({
        id: 'src-1',
        type: 'NEWS_PUBLICATION',
        priority: 4,
      }),
      create: async () => ({ id: 'src-1', type: 'NEWS_PUBLICATION', priority: 4 }),
    },
    evidence: {
      create: async ({ data }: { data: unknown }) => {
        evidence.push(data);
        return { id: `ev-${evidence.length}`, ...(data as object) };
      },
    },
    aIUpdate: {
      create: async ({ data }: { data: unknown }) => {
        aiUpdates.push(data);
        return { id: `ai-${aiUpdates.length}` };
      },
    },
    conflict: {
      create: async ({ data }: { data: unknown }) => {
        conflicts.push(data);
        return { id: `cf-${conflicts.length}` };
      },
    },
    changeRecord: {
      create: async ({ data }: { data: unknown }) => {
        changeRecords.push(data);
        return { id: `ch-${changeRecords.length}` };
      },
    },
    movieCast: {
      findFirst: async ({ where }: { where: { movieId: string; personId: string } }) =>
        (casts as Array<{ movieId: string; personId: string }>).find(
          (c) => c.movieId === where.movieId && c.personId === where.personId,
        ) ?? null,
      create: async ({ data }: { data: unknown }) => {
        casts.push(data);
        return data;
      },
    },
    movieCrew: {
      findFirst: async () => null,
      create: async ({ data }: { data: unknown }) => data,
    },
    _movies: movies,
    _evidence: evidence,
    _aiUpdates: aiUpdates,
    _conflicts: conflicts,
    _casts: casts,
    _news: newsArticles,
  };
  return prisma as unknown as Parameters<typeof runCatalogueEnrichment>[0] & {
    _movies: typeof movies;
    _evidence: typeof evidence;
    _aiUpdates: typeof aiUpdates;
    _conflicts: typeof conflicts;
    _casts: typeof casts;
    _news: typeof newsArticles;
  };
}

describe('runCatalogueEnrichment create-once', () => {
  it('creates PENDING_REVIEW once for title+year; second run does not duplicate', async () => {
    const prisma = makePrismaMock();
    const candidate: DiscoveryCandidate = {
      title: 'New Kannada Film',
      year: 2026,
      sourceName: 'Cinema Express',
      sourceUrl: 'https://example.com/a',
    };

    const first = await runCatalogueEnrichment(prisma, { candidates: [candidate] });
    assert.equal(first.moviesCreated, 1);
    assert.equal(prisma._movies.length, 1);
    assert.equal(prisma._movies[0]!.publicationStatus, 'PENDING_REVIEW');

    const second = await runCatalogueEnrichment(prisma, { candidates: [candidate] });
    assert.equal(second.moviesCreated, 0);
    assert.equal(prisma._movies.length, 1);
  });

  it('skips title-only create', async () => {
    const prisma = makePrismaMock();
    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [{ title: 'Only Title', sourceName: 'News' }],
    });
    assert.equal(stats.moviesCreated, 0);
    assert.equal(stats.moviesSkipped, 1);
    assert.equal(prisma._movies.length, 0);
  });

  it('creates PENDING_REVIEW once from person-led shooting headline candidate; links news; no duplicate', async () => {
    const sourceUrl = 'https://example.com/a-for-anand';
    const prisma = makePrismaMock({
      news: [{ id: 'n1', sourceUrl, movieId: null, headlineEn: 'x' }],
    });
    const candidates = extractDiscoveryCandidatesFromNewsItems(
      [
        {
          feedId: 'toi',
          title:
            "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
          link: sourceUrl,
          summary: null,
          publishedAt: null,
          sourceName: 'TOI',
          imageUrl: null,
        },
      ],
      25,
    );
    assert.equal(candidates[0]!.title, 'A For Anand');

    const first = await runCatalogueEnrichment(prisma, { candidates });
    assert.equal(first.moviesCreated, 1);
    assert.equal(prisma._movies[0]!.titleEn, 'A For Anand');
    assert.equal(prisma._movies[0]!.publicationStatus, 'PENDING_REVIEW');
    assert.equal(prisma._news[0]!.movieId, prisma._movies[0]!.id);
    assert.equal(first.outcomes.MOVIE_CREATED, 1);

    const second = await runCatalogueEnrichment(prisma, { candidates });
    assert.equal(second.moviesCreated, 0);
    assert.equal(prisma._movies.length, 1);
  });

  it('creates PENDING_REVIEW once from title + media release signal; rematch does not duplicate', async () => {
    const prisma = makePrismaMock();
    const candidate: DiscoveryCandidate = {
      title: 'Sankeerthana',
      mediaReleaseSignal: true,
      sourceName: 'TOI',
      sourceUrl: 'https://example.com/sankeerthana-trailer',
      sourceType: 'NEWS_PUBLICATION',
    };

    const first = await runCatalogueEnrichment(prisma, { candidates: [candidate] });
    assert.equal(first.moviesCreated, 1);
    assert.equal(prisma._movies.length, 1);
    assert.equal(prisma._movies[0]!.publicationStatus, 'PENDING_REVIEW');
    assert.equal(prisma._movies[0]!.titleEn, 'Sankeerthana');

    const second = await runCatalogueEnrichment(prisma, { candidates: [candidate] });
    assert.equal(second.moviesCreated, 0);
    assert.equal(prisma._movies.length, 1);
  });

  it('enriches matched film from trailer candidate without creating a second Movie', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'existing-sank',
          slug: 'sankeerthana',
          titleEn: 'Sankeerthana',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: null,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: null,
          verifiedReleaseDate: null,
        },
      ],
    });

    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Sankeerthana',
          mediaReleaseSignal: true,
          posterUrl: 'https://cdn.example/sank-poster.jpg',
          sourceName: 'TOI',
          sourceType: 'NEWS_PUBLICATION',
        },
      ],
    });
    assert.equal(stats.moviesCreated, 0);
    assert.equal(prisma._movies.length, 1);
  });

  it('does not create when matched existing film (poster/cast signal)', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'existing',
          slug: 'kantara',
          titleEn: 'Kantara',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: 2022,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: null,
          verifiedReleaseDate: null,
        },
      ],
    });

    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Kantara',
          year: 2022,
          posterUrl: 'https://cdn.example/poster.jpg',
          sourceName: 'News',
          sourceType: 'NEWS_PUBLICATION',
        },
      ],
    });
    assert.equal(stats.moviesCreated, 0);
    assert.equal(prisma._movies.length, 1);
  });
});

describe('runCatalogueEnrichment enrichment + conflicts', () => {
  it('stores Evidence when enriching an allowed empty field on PUBLIC movie', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'pub1',
          slug: 'film-a',
          titleEn: 'Film A',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: 2024,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: null,
          verifiedReleaseDate: null,
        },
      ],
    });
    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Film A',
          year: 2024,
          posterUrl: 'https://cdn.example/p.jpg',
          sourceName: 'Cinema Express',
          sourceType: 'NEWS_PUBLICATION',
        },
      ],
    });
    assert.ok(stats.moviesEnriched >= 1 || stats.updatesProposed >= 1 || stats.fieldsChanged >= 1);
    assert.ok(prisma._evidence.length >= 1);
    assert.equal(prisma._movies[0]!.publicationStatus, 'PUBLIC');
  });

  it('records conflict / propose when release date differs from verified', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'pub2',
          slug: 'film-b',
          titleEn: 'Film B',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: 2024,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: new Date('2024-01-01'),
          verifiedReleaseDate: new Date('2024-01-01'),
        },
      ],
    });
    await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Film B',
          year: 2024,
          releaseDate: '2024-06-15',
          sourceName: 'Gossip Blog',
          sourceType: 'NEWS_PUBLICATION',
        },
      ],
    });
    // News is evidence-only for release — expect propose/conflict, not silent overwrite of verified
    const verified = prisma._movies[0]!.verifiedReleaseDate as Date;
    assert.equal(verified.toISOString().slice(0, 10), '2024-01-01');
    assert.ok(
      prisma._aiUpdates.length + prisma._conflicts.length + prisma._evidence.length >= 1,
    );
  });
});

describe('backfillCatalogueFromNews', () => {
  it('dry-run scans unlinked news and does not persist movies', async () => {
    const prisma = makePrismaMock({
      news: [
        {
          id: 'n-bf',
          sourceUrl: 'https://example.com/bf',
          movieId: null,
          headlineEn:
            "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
          summaryEn: null,
          imageUrl: null,
          createdAt: new Date('2026-09-01T00:00:00.000Z'),
          source: { name: 'TOI' },
        },
      ],
    });
    // backfill uses newsArticle.findMany — ensure mock returns seeded rows with fields
    (prisma as { newsArticle: { findMany: () => Promise<unknown[]> } }).newsArticle.findMany =
      async () =>
        prisma._news.map((n) => ({
          ...n,
          summaryEn: n.summaryEn ?? null,
          imageUrl: n.imageUrl ?? null,
          createdAt: n.createdAt ?? new Date(),
          source: n.source ?? { name: 'TOI' },
        }));

    const result = await backfillCatalogueFromNews(prisma, { take: 10, dryRun: true });
    assert.equal(result.scanned, 1);
    assert.equal(result.withFilmEntity, 1);
    assert.equal(result.dryRun, true);
    assert.equal(result.catalogue.moviesCreated, 1); // dry-run counter
    assert.equal(prisma._movies.length, 0);
  });
});

describe('runCatalogueEnrichment people', () => {
  it('links reliable person match without creating Person', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'm1',
          slug: 'film-c',
          titleEn: 'Film C',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: 2025,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: null,
          verifiedReleaseDate: null,
        },
      ],
      people: [{ id: 'p1', nameEn: 'Rishab Shetty', nameKn: null, aliases: [] }],
    });
    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Film C',
          year: 2025,
          personCredits: [{ name: 'Rishab Shetty', role: 'cast' }],
          sourceName: 'News',
        },
      ],
    });
    assert.equal(stats.peopleLinked, 1);
    assert.equal(prisma._casts.length, 1);
  });

  it('skips unmatched name-only credit (peopleSkipped)', async () => {
    const prisma = makePrismaMock({
      movies: [
        {
          id: 'm2',
          slug: 'film-d',
          titleEn: 'Film D',
          titleKn: null,
          tmdbId: null,
          imdbId: null,
          year: 2025,
          publicationStatus: 'PUBLIC',
          posterUrl: null,
          synopsisEn: null,
          releaseDate: null,
          verifiedReleaseDate: null,
        },
      ],
      people: [],
    });
    const stats = await runCatalogueEnrichment(prisma, {
      candidates: [
        {
          title: 'Film D',
          year: 2025,
          personCredits: [{ name: 'Unknown Extra', role: 'cast' }],
          sourceName: 'News',
        },
      ],
    });
    assert.equal(stats.peopleSkipped, 1);
    assert.equal(stats.peopleLinked, 0);
    assert.equal(prisma._casts.length, 0);
  });
});

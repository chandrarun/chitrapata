import type { ZodType } from 'zod';
import {
  databaseConsistencySchema,
  duplicateDetectionSchema,
  entityResolutionSchema,
  galleryExtractionSchema,
  interviewExtractionSchema,
  movieExtractionSchema,
  newsClassificationSchema,
  personExtractionSchema,
  productionStatusSchema,
  releaseDateSchema,
  sourceHealthSchema,
} from '../schemas/index.ts';
import { conflictResolutionSchema } from '../schemas/conflict.ts';
import { createDemoEvidence, createDemoProposalMeta } from '../core/evidence.ts';
import type { AIProvider, AIProviderOptions } from './types.ts';

const DEMO_SOURCE = {
  sourceUrl: 'https://demo.chitrapata.local/mock-feed',
  sourceTitle: 'Chitrapata DEMO intelligence feed (not real data)',
};

function schemaKey(schema: ZodType<unknown>): string | undefined {
  return schema.description;
}

function demoEvidence(excerpt: string) {
  return [
    createDemoEvidence({
      ...DEMO_SOURCE,
      excerpt,
      language: 'mixed',
    }),
  ];
}

const mockFactories: Record<string, () => unknown> = {
  movieExtraction: () => ({
    meta: createDemoProposalMeta(
      'DEMO movie extraction proposal',
      87,
      demoEvidence(
        '[DEMO] Structured movie fields extracted from a sample feed item. Replace with verified source excerpts before publishing.',
      ),
      'Mock provider returns a labeled demo proposal only; no real-world facts are asserted.',
    ),
    movie: {
      title: '[DEMO] Sample Kannada Film Title',
      kannadaTitle: '[DEMO] ನಮೂನೆ ಚಿತ್ರ ಶೀರ್ಷಿಕೆ',
      status: 'shooting',
      genre: ['DEMO-drama'],
      productionHouse: '[DEMO] Sample Production House',
      synopsis:
        '[DEMO] Placeholder synopsis for architecture testing. Not sourced from live news.',
    },
    relatedPersonNames: ['[DEMO] Sample Actor', '[DEMO] Sample Director'],
  }),

  personExtraction: () => ({
    meta: createDemoProposalMeta(
      'DEMO person extraction proposal',
      84,
      demoEvidence('[DEMO] Person profile fields proposed from mock interview snippet.'),
      'Deterministic mock output for admin review workflow testing.',
    ),
    person: {
      name: '[DEMO] Sample Artist',
      kannadaName: '[DEMO] ನಮೂನೆ ಕಲಾವಿದ',
      profession: 'actor',
      bio: '[DEMO] Biography placeholder for pipeline validation.',
    },
    filmographyTitles: ['[DEMO] Sample Film A'],
  }),

  productionStatus: () => ({
    meta: createDemoProposalMeta(
      'DEMO production status update',
      91,
      demoEvidence('[DEMO] Production stage change detected in mock monitor input.'),
      'Stage transition is illustrative; verify against primary sources.',
    ),
    movieTitle: '[DEMO] Sample Kannada Film Title',
    currentStage: 'post-production',
    previousStage: 'shooting-completed',
    stageChanged: true,
    notes: '[DEMO] Post-production work flagged in mock pipeline.',
  }),

  releaseDate: () => ({
    meta: createDemoProposalMeta(
      'DEMO release date proposal',
      78,
      demoEvidence('[DEMO] Tentative release window mentioned in mock calendar feed.'),
      'Date requires human confirmation before calendar publish.',
    ),
    movieTitle: '[DEMO] Sample Kannada Film Title',
    expectedRelease: '[DEMO] Q4 2026 (unconfirmed)',
    isConfirmed: false,
    venueHint: '[DEMO] Wide Kannada release',
  }),

  newsClassification: () => ({
    meta: createDemoProposalMeta(
      'DEMO news classification',
      92,
      demoEvidence('[DEMO] Headline classified against Chitrapata taxonomy in mock run.'),
      'Category labels are demo suggestions for editorial review.',
    ),
    headline: '[DEMO] Sample cinema headline for classification',
    category: 'cinema',
    editorialLabels: ['UPDATE'],
    relatedMovieTitles: ['[DEMO] Sample Kannada Film Title'],
    relatedPersonNames: ['[DEMO] Sample Artist'],
    isRelevant: true,
  }),

  interviewExtraction: () => ({
    meta: createDemoProposalMeta(
      'DEMO interview extraction',
      86,
      demoEvidence('[DEMO] Quote highlights extracted from mock transcript.'),
      'Quotes are placeholders and must not be published as real testimonials.',
    ),
    title: '[DEMO] Sample interview segment',
    intervieweeName: '[DEMO] Sample Artist',
    movieTitle: '[DEMO] Sample Kannada Film Title',
    quoteHighlights: [
      '[DEMO] "This is a placeholder quote for review UI testing."',
    ],
    publishedAt: new Date().toISOString(),
  }),

  galleryExtraction: () => ({
    meta: createDemoProposalMeta(
      'DEMO gallery extraction',
      83,
      demoEvidence('[DEMO] Image metadata proposed from mock gallery crawl.'),
      'Image URLs point to demo placeholders only.',
    ),
    images: [
      {
        alt: '[DEMO] On-set still placeholder',
        caption: '[DEMO] Mock gallery caption for architecture validation',
        imageUrl: 'https://demo.chitrapata.local/images/demo-still.jpg',
        movieTitle: '[DEMO] Sample Kannada Film Title',
        personNames: ['[DEMO] Sample Artist'],
        photographyType: 'on-set',
      },
    ],
  }),

  entityResolution: () => ({
    meta: createDemoProposalMeta(
      'DEMO entity resolution',
      88,
      demoEvidence('[DEMO] Alias match scored against mock entity index.'),
      'Resolution result is deterministic and uses demo IDs only.',
    ),
    query: '[DEMO] Sample Artist',
    entityType: 'person',
    resolvedId: 'demo-person-001',
    resolvedName: '[DEMO] Sample Artist',
    matchScore: 0.91,
    candidateIds: ['demo-person-001', 'demo-person-002'],
  }),

  conflictResolution: () => ({
    meta: createDemoProposalMeta(
      'DEMO conflict resolution',
      72,
      demoEvidence('[DEMO] Competing field values detected in mock merge scenario.'),
      'Conflict recommendation requires human decision in production.',
    ),
    entityType: 'movie',
    entityId: 'demo-movie-001',
    field: 'releaseDate',
    existingValue: '[DEMO] 2026-01-15',
    proposedValue: '[DEMO] 2026-01-22',
    recommendation: 'defer-human',
    rationale: '[DEMO] Sources disagree; defer until verified.',
  }),

  duplicateDetection: () => ({
    meta: createDemoProposalMeta(
      'DEMO duplicate detection',
      90,
      demoEvidence('[DEMO] Duplicate pair surfaced by mock similarity scan.'),
      'Pair uses demo IDs; run against real catalog in production.',
    ),
    entityType: 'movie',
    pairs: [
      {
        primaryId: 'demo-movie-001',
        duplicateId: 'demo-movie-002',
        score: 0.93,
        reasons: ['identical normalized title', 'same release date'],
      },
    ],
  }),

  sourceHealth: () => ({
    meta: createDemoProposalMeta(
      'DEMO source health check',
      96,
      demoEvidence('[DEMO] Mock probe results for configured intelligence sources.'),
      'Latency and status values are simulated.',
    ),
    sources: [
      {
        name: 'DEMO Kannada cinema RSS',
        url: 'https://demo.chitrapata.local/rss',
        status: 'healthy',
        latencyMs: 120,
        lastCheckedAt: new Date().toISOString(),
      },
      {
        name: 'DEMO social monitor',
        url: 'https://demo.chitrapata.local/social',
        status: 'degraded',
        latencyMs: 890,
        lastCheckedAt: new Date().toISOString(),
      },
    ],
  }),

  databaseConsistency: () => ({
    meta: createDemoProposalMeta(
      'DEMO database consistency check',
      94,
      demoEvidence('[DEMO] Mock referential integrity scan across demo entities.'),
      'Issues listed are synthetic for admin QA workflows.',
    ),
    issues: [
      {
        code: 'DEMO_ORPHAN_GALLERY_REF',
        severity: 'warning',
        entityType: 'gallery',
        entityId: 'demo-gallery-001',
        message: '[DEMO] Gallery image references missing movieId.',
      },
    ],
    checkedEntities: 42,
  }),
};

const schemaRegistry: Record<string, ZodType<unknown>> = {
  movieExtraction: movieExtractionSchema,
  personExtraction: personExtractionSchema,
  productionStatus: productionStatusSchema,
  releaseDate: releaseDateSchema,
  newsClassification: newsClassificationSchema,
  interviewExtraction: interviewExtractionSchema,
  galleryExtraction: galleryExtractionSchema,
  entityResolution: entityResolutionSchema,
  conflictResolution: conflictResolutionSchema,
  duplicateDetection: duplicateDetectionSchema,
  sourceHealth: sourceHealthSchema,
  databaseConsistency: databaseConsistencySchema,
};

export class MockAIProvider implements AIProvider {
  readonly name = 'mock';

  async completeStructured<T>(
    _prompt: string,
    schema: ZodType<T>,
    _options?: AIProviderOptions,
  ): Promise<T> {
    const key = schemaKey(schema);
    if (!key) {
      throw new Error('MockAIProvider requires schemas to define .describe(key).');
    }

    const factory = mockFactories[key];
    if (!factory) {
      throw new Error(`MockAIProvider has no fixture for schema "${key}".`);
    }

    const registered = schemaRegistry[key];
    if (registered && registered !== schema) {
      return schema.parse(factory()) as T;
    }

    return schema.parse(factory()) as T;
  }
}

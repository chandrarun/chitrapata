import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMovieTitleDecision,
  isRejectedTitleCandidate,
  MIN_CREATE_TITLE_CONFIDENCE,
} from './movieTitleExtraction.js';
import type { ArticlePageEvidence } from './articlePage.js';

describe('extractMovieTitleDecision', () => {
  it('extracts Life Today from OTT release SEO headline (not OTT)', () => {
    const d = extractMovieTitleDecision({
      headline:
        'Life Today Movie OTT Release Date: Kannada and Tamil Versions Now Streaming on Sun NXT from October 9, 2026 - Kerala TV',
    });
    assert.equal(d.candidateTitle, 'Life Today');
    assert.ok(d.confidence >= MIN_CREATE_TITLE_CONFIDENCE);
    assert.equal(d.developmentType, 'ott_release');
    assert.equal(d.contentType, 'movie');
    assert.notEqual(d.candidateTitle, 'OTT');
  });

  it('extracts A For Anand from person-led shooting headline', () => {
    const d = extractMovieTitleDecision({
      headline:
        "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
    });
    assert.equal(d.candidateTitle, 'A For Anand');
    assert.equal(d.developmentType, 'filming');
    assert.ok(d.confidence >= MIN_CREATE_TITLE_CONFIDENCE);
  });

  it('rejects generic trailer headline with no film identity', () => {
    const d = extractMovieTitleDecision({
      headline: 'New Kannada Movie Trailer Released Today',
    });
    assert.equal(d.candidateTitle, null);
    assert.ok(
      d.decisionReason.includes('generic') || d.decisionReason.includes('no_confident'),
    );
  });

  it('rejects platform-as-title when context is streaming-on', () => {
    assert.equal(
      isRejectedTitleCandidate('Sun NXT', 'Life Today now streaming on Sun NXT'),
      true,
    );
    assert.equal(isRejectedTitleCandidate('OTT', 'Life Today Movie OTT Release Date'), true);
  });

  it('boosts confidence when page JSON-LD agrees', () => {
    const page: ArticlePageEvidence = {
      url: 'https://example.com/life-today',
      canonicalUrl: 'https://example.com/life-today',
      pageTitle: 'Life Today OTT Release',
      metaDescription: null,
      ogTitle: 'Life Today',
      ogDescription: null,
      jsonLdMovieNames: ['Life Today'],
      jsonLdHeadline: null,
      textExcerpt: 'Life Today is streaming',
      publishedHint: null,
      fetchStatus: 'ok',
    };
    const d = extractMovieTitleDecision({
      headline: 'Life Today Movie OTT Release Date: Streaming on Sun NXT',
      page,
    });
    assert.equal(d.candidateTitle, 'Life Today');
    assert.ok(d.confidence >= 0.75);
    assert.ok(d.supportingEvidence.some((e) => e.startsWith('jsonld:') || e.startsWith('page:')));
  });
});

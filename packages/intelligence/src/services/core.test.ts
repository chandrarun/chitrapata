import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, similarity, monthBounds, currentTargetPeriod } from '../utils/normalize.js';
import { matchMovieEntity, matchPersonName } from '../services/entityResolution.js';
import { classifyKannadaFilm, interpretProductionPhrase } from '../services/kannadaClassifier.js';
import { scoreConfidence, canAutoApprove, getSourceWeight } from '../services/confidence.js';
import { detectChanges, detectConflicts } from '../services/changeDetection.js';

describe('normalize', () => {
  it('normalizes titles', () => {
    assert.equal(normalizeText('  Kantara: Chapter 1  '), 'kantara chapter 1');
  });

  it('computes similarity for near-duplicates', () => {
    assert.ok(similarity('Kantara 2', 'Kantara 2') === 1);
    assert.ok(similarity('Rishab Shetty', 'Rishabh Shetty') > 0.8);
  });

  it('calculates month bounds', () => {
    const { start, end } = monthBounds(2026, 10);
    assert.equal(start.toISOString().slice(0, 10), '2026-10-01');
    assert.equal(end.getUTCMonth(), 9);
  });

  it('current target period', () => {
    const p = currentTargetPeriod(new Date(Date.UTC(2026, 8, 27)));
    assert.equal(p.targetYear, 2026);
    assert.equal(p.targetMonth, 9);
  });
});

describe('entity resolution', () => {
  it('matches by tmdb id', () => {
    const r = matchMovieEntity(
      { title: 'Other', tmdbId: 42 },
      [{ id: 'm1', title: 'Kantara', tmdbId: 42 }],
    );
    assert.equal(r.matchedId, 'm1');
    assert.equal(r.method, 'external_id');
  });

  it('does not auto-merge low confidence', () => {
    const r = matchMovieEntity(
      { title: 'Completely Different Film' },
      [{ id: 'm1', title: 'Kantara Chapter 1' }],
    );
    assert.equal(r.matchedId, null);
  });

  it('resolves person aliases', () => {
    const r = matchPersonName('Rishabh Shetty', [
      { id: 'p1', name: 'Rishab Shetty', aliases: ['ರಿಷಬ್ ಶೆಟ್ಟಿ'] },
    ]);
    assert.ok(r.confidence > 0.75);
  });
});

describe('kannada classifier', () => {
  it('confirms kn original language', () => {
    const r = classifyKannadaFilm({ originalLanguage: 'kn', titleEn: 'Test' });
    assert.equal(r.industry, 'KANNADA_CINEMA');
    assert.equal(r.verified, true);
  });

  it('rejects hindi as other indian', () => {
    const r = classifyKannadaFilm({ originalLanguage: 'hi' });
    assert.equal(r.industry, 'OTHER_INDIAN');
  });

  it('interprets kannada shooting completed', () => {
    assert.equal(interpretProductionPhrase('ಚಿತ್ರದ ಶೂಟಿಂಗ್ ಪೂರ್ಣಗೊಂಡಿದೆ'), 'SHOOTING_COMPLETED');
    assert.equal(interpretProductionPhrase("The film's shooting has been wrapped up."), 'SHOOTING_COMPLETED');
  });
});

describe('confidence & weighting', () => {
  it('weights official production highest', () => {
    assert.equal(getSourceWeight('OFFICIAL_PRODUCTION'), 1);
    assert.ok(getSourceWeight('DISCOVERY_ONLY') < 0.3);
  });

  it('never auto-approves conflicts or high-impact fields', () => {
    assert.equal(canAutoApprove('releaseDate', 0.99, false), false);
    assert.equal(canAutoApprove('posterUrl', 0.99, true), false);
    assert.equal(canAutoApprove('posterUrl', 0.99, false), true);
  });

  it('auto-fills empty safe fields from TMDB-level confidence', () => {
    assert.equal(canAutoApprove('posterUrl', 0.7, false, { fillingEmpty: true }), true);
    assert.equal(canAutoApprove('synopsisEn', 0.7, false, { fillingEmpty: true }), true);
    assert.equal(canAutoApprove('posterUrl', 0.7, false, { fillingEmpty: false }), false);
  });

  it('scores TMDB below official', () => {
    assert.ok(
      scoreConfidence({ sourceType: 'OFFICIAL_PRODUCTION' }) >
        scoreConfidence({ sourceType: 'STRUCTURED_DATABASE' }),
    );
  });
});

describe('change & conflict detection', () => {
  it('detects field changes', () => {
    const changes = detectChanges(
      { releaseDate: '2026-10-15', titleEn: 'A' },
      { releaseDate: '2026-10-22', titleEn: 'A' },
    );
    assert.equal(changes.length, 1);
    assert.equal(changes[0].field, 'releaseDate');
  });

  it('detects conflicts across sources', () => {
    const conflicts = detectConflicts([
      { field: 'releaseDate', value: '15 October', sourceName: 'A' },
      { field: 'releaseDate', value: '22 October', sourceName: 'B' },
    ]);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].severity, 'HIGH');
  });

  it('idempotent — same values no change', () => {
    assert.equal(detectChanges({ a: '1' }, { a: '1' }).length, 0);
  });
});

describe('google headline title extraction', () => {
  it('extracts title from shooting headline', async () => {
    const { extractFilmTitleFromHeadline } = await import('../discovery/google.js');
    assert.equal(
      extractFilmTitleFromHeadline('Pinaka starts shooting for Dasara release'),
      'Pinaka',
    );
    assert.equal(
      extractFilmTitleFromHeadline("'Brindavihari' wraps shooting in Mysuru"),
      'Brindavihari',
    );
  });

  it('extracts title from Official Trailer / Teaser / Poster headlines without over-stripping at dash', async () => {
    const {
      extractFilmTitleFromHeadline,
      isOfficialMediaReleaseHeadline,
    } = await import('../discovery/google.js');
    assert.equal(
      extractFilmTitleFromHeadline(
        'Sankeerthana - Official Trailer | Kannada Movie News - The Times of India',
      ),
      'Sankeerthana',
    );
    assert.equal(
      extractFilmTitleFromHeadline('Kantara Chapter 2 - Official Teaser | Sandalwood'),
      'Kantara Chapter 2',
    );
    assert.equal(
      extractFilmTitleFromHeadline('Max - Official Poster Out Now'),
      'Max',
    );
    assert.equal(
      isOfficialMediaReleaseHeadline('Sankeerthana - Official Trailer | News'),
      true,
    );
    assert.equal(isOfficialMediaReleaseHeadline('Pinaka starts shooting'), false);
  });

  it('extracts title before Movie OTT / Release Date meta (not OTT as title)', async () => {
    const { extractFilmTitleFromHeadline } = await import('../discovery/google.js');
    assert.equal(
      extractFilmTitleFromHeadline(
        'Life Today Movie OTT Release Date: Kannada and Tamil Versions Now Streaming on Sun NXT from October 9, 2026 - Kerala TV',
      ),
      'Life Today',
    );
    assert.notEqual(
      extractFilmTitleFromHeadline(
        'Life Today Movie OTT Release Date: Kannada and Tamil Versions Now Streaming',
      ),
      'OTT',
    );
  });

  it('extracts film title from person-led shooting / titled headlines (never the person)', async () => {
    const {
      extractFilmTitleFromHeadline,
      isProductionCommencementHeadline,
    } = await import('../discovery/google.js');
    const { extractPersonNamesFromHeadline } = await import('../discovery/people.js');

    assert.equal(
      extractFilmTitleFromHeadline(
        "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
      ),
      'A For Anand',
    );
    assert.equal(
      extractFilmTitleFromHeadline(
        "Shivarajkumar's next titled A For Anand goes on floors",
      ),
      'A For Anand',
    );
    assert.equal(
      extractFilmTitleFromHeadline(
        'Kannada film A For Anand starring Shivarajkumar starts shooting',
      ),
      'A For Anand',
    );
    assert.equal(
      extractFilmTitleFromHeadline('Pinaka starts shooting for Dasara release'),
      'Pinaka',
    );
    assert.equal(
      isProductionCommencementHeadline(
        "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
      ),
      true,
    );
    const people = extractPersonNamesFromHeadline(
      "Raveena Tandon begins shooting for Shivarajkumar's Kannada film A For Anand",
    );
    assert.ok(people.includes('Raveena Tandon'));
    assert.ok(people.includes('Shivarajkumar'));
  });
});

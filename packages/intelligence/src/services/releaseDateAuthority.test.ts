import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideReleaseDateUpdate,
  qualifiesAsReleasedToday,
  isCanonicalReleaseSource,
} from './releaseDateAuthority.js';

describe('release date authority', () => {
  it('treats TMDB as evidence-only for empty provisional', () => {
    const d = decideReleaseDateUpdate({
      claim: { value: '2026-09-15', sourceType: 'STRUCTURED_DATABASE', sourceName: 'TMDB' },
      currentCanonical: null,
      currentProvisional: null,
    });
    assert.equal(d.action, 'set_provisional');
    assert.equal('value' in d && d.value, '2026-09-15');
  });

  it('never lets TMDB overwrite an existing provisional silently', () => {
    const d = decideReleaseDateUpdate({
      claim: { value: '2026-09-22', sourceType: 'STRUCTURED_DATABASE' },
      currentCanonical: null,
      currentProvisional: '2026-09-15',
    });
    assert.equal(d.action, 'propose');
  });

  it('never lets TMDB set or change Chitrapata canonical', () => {
    const match = decideReleaseDateUpdate({
      claim: { value: '2026-09-15', sourceType: 'STRUCTURED_DATABASE' },
      currentCanonical: '2026-09-15',
      currentProvisional: '2026-09-15',
    });
    assert.equal(match.action, 'ignore');

    const differ = decideReleaseDateUpdate({
      claim: { value: '2026-09-22', sourceType: 'TMDB' },
      currentCanonical: '2026-09-15',
    });
    assert.equal(differ.action, 'propose');
  });

  it('allows primary sources to establish canonical when strong enough', () => {
    const d = decideReleaseDateUpdate({
      claim: { value: '2026-09-15', sourceType: 'OFFICIAL_PRODUCTION' },
      currentCanonical: null,
      supportingCanonicalClaims: 1,
    });
    assert.equal(d.action, 'set_canonical');
  });

  it('flags official disagreement with canonical as conflict', () => {
    const d = decideReleaseDateUpdate({
      claim: { value: '2026-09-22', sourceType: 'OFFICIAL_MOVIE' },
      currentCanonical: '2026-09-15',
    });
    assert.equal(d.action, 'conflict');
  });

  it('Released Today requires verified theatrical date, not provisional', () => {
    assert.equal(
      qualifiesAsReleasedToday(
        { verifiedReleaseDate: '2026-09-27', theatricalReleaseVerified: true, language: 'kn' },
        '2026-09-27',
      ),
      true,
    );
    assert.equal(
      qualifiesAsReleasedToday(
        { verifiedReleaseDate: null, theatricalReleaseVerified: false, language: 'kn' },
        '2026-09-27',
      ),
      false,
    );
  });

  it('recognizes canonical source types', () => {
    assert.equal(isCanonicalReleaseSource('OFFICIAL_PRODUCTION'), true);
    assert.equal(isCanonicalReleaseSource('STRUCTURED_DATABASE'), false);
    assert.equal(isCanonicalReleaseSource('TMDB'), false);
  });
});

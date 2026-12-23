import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseToiKannadaMoviesHtml,
  parseToiReleaseDate,
  TOI_KANNADA_SOURCE_NAME,
} from './toiKannadaMovies.js';

const FIXTURE = `
<div class="mr_lft_box"><div class="FIL_left"><a href="/entertainment/kannada/movie-details/rohini-aarane-taragathi/movieshow/133375017.cms"><div class="imgPatch_1x1_42"><img loading="lazy" src="https://static.toiimg.com/thumb/msid-133375017.jpg" alt="Rohini Aarane Taragathi" title="Rohini Aarane Taragathi"></div></a></div><div class="FIL_right"><a href="/entertainment/kannada/movie-details/rohini-aarane-taragathi/movieshow/133375017.cms"><h3>Rohini Aarane Taragathi</h3></a><div><p class="castnames_wrapper">Cast</p><div class="mrB10 clearfix"><small>Kannada | </small><small>Drama | U</small></div><h4>23 Oct 2026 |  1 hr 39 mins
</h4></div></div></div>
<div class="mr_lft_box"><div class="FIL_left"><a href="/entertainment/kannada/movie-details/appu-garage/movieshow/134887354.cms"></a></div><div class="FIL_right"><a href="/entertainment/kannada/movie-details/appu-garage/movieshow/134887354.cms"><h3>Appu Garage</h3></a><div class="mrB10 clearfix"><small>Kannada | </small><small>Action, Drama</small></div><h4>30 Oct 2026</h4></div></div>
<div class="mr_lft_box"><div class="FIL_right"><a href="/entertainment/kannada/movie-details/bentlee/movieshow/1.cms"><h3>Bentlee: The Brave Boy</h3></a><div class="mrB10 clearfix"><small>English | </small><small>Drama</small></div><h4>18 Sep 2026 | 1 hr 55 mins</h4></div></div>
<div class="mr_lft_box"><div class="FIL_right"><a href="/entertainment/kannada/movie-details/common-man/movieshow/2.cms"><h3>Common Man</h3></a><div class="mrB10 clearfix"><small>Kannada | </small><small>Drama</small></div></div></div>
`;

describe('parseToiReleaseDate', () => {
  it('parses day-month-year listing dates', () => {
    assert.equal(parseToiReleaseDate('23 Oct 2026'), '2026-10-23');
    assert.equal(parseToiReleaseDate('06 Nov 2026'), '2026-11-06');
    assert.equal(parseToiReleaseDate('01 Dec 2026'), '2026-12-01');
  });

  it('returns null for missing or invalid input', () => {
    assert.equal(parseToiReleaseDate(null), null);
    assert.equal(parseToiReleaseDate('TBA'), null);
  });
});

describe('parseToiKannadaMoviesHtml', () => {
  it('extracts Kannada titles and release dates from listing cards', () => {
    const films = parseToiKannadaMoviesHtml(FIXTURE);
    assert.equal(films.length, 3);

    const rohini = films.find((f) => f.title === 'Rohini Aarane Taragathi');
    assert.ok(rohini);
    assert.equal(rohini.releaseDate, '2026-10-23');
    assert.equal(rohini.originalLanguage, 'kn');
    assert.equal(rohini.sourceName, TOI_KANNADA_SOURCE_NAME);
    assert.equal(rohini.sourceType, 'NEWS_PUBLICATION');
    assert.match(
      rohini.discoveryUrl,
      /\/entertainment\/kannada\/movie-details\/rohini-aarane-taragathi\//,
    );
    assert.ok(rohini.posterUrl?.includes('static.toiimg.com'));

    const appu = films.find((f) => f.title === 'Appu Garage');
    assert.ok(appu);
    assert.equal(appu.releaseDate, '2026-10-30');

    const common = films.find((f) => f.title === 'Common Man');
    assert.ok(common);
    assert.equal(common.releaseDate, null);
  });

  it('skips non-Kannada language cards on the listing', () => {
    const films = parseToiKannadaMoviesHtml(FIXTURE);
    assert.equal(
      films.some((f) => /bentlee/i.test(f.title)),
      false,
    );
  });
});

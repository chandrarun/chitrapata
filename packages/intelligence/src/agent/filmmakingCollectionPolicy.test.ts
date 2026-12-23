import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isFilmmakingBrowserScrapeEnabled,
  isFilmmakingYoutubeSearchDiscoveryEnabled,
  isFilmmakingYoutubeVideosListEnabled,
  filmmakingDiscoveryDisabledMessage,
} from './filmmakingCollectionPolicy.js';

describe('filmmakingCollectionPolicy', () => {
  it('never enables browser scrape in production', () => {
    assert.equal(
      isFilmmakingBrowserScrapeEnabled({
        NODE_ENV: 'production',
        FILMMAKING_BROWSER_SCRAPE_ENABLED: 'true',
      }),
      false,
    );
  });

  it('disables browser scrape by default outside production', () => {
    assert.equal(
      isFilmmakingBrowserScrapeEnabled({
        NODE_ENV: 'development',
      }),
      false,
    );
  });

  it('allows scrape only with explicit flag outside production', () => {
    assert.equal(
      isFilmmakingBrowserScrapeEnabled({
        NODE_ENV: 'development',
        FILMMAKING_BROWSER_SCRAPE_ENABLED: 'true',
      }),
      true,
    );
  });

  it('keeps multi-channel search discovery hard-off', () => {
    assert.equal(
      isFilmmakingYoutubeSearchDiscoveryEnabled({
        FILMMAKING_YOUTUBE_SEARCH_DISCOVERY_ENABLED: 'true',
      }),
      false,
    );
  });

  it('gates videos.list behind explicit env', () => {
    assert.equal(isFilmmakingYoutubeVideosListEnabled({}), false);
    assert.equal(
      isFilmmakingYoutubeVideosListEnabled({ FILMMAKING_YOUTUBE_VIDEOS_LIST_ENABLED: 'true' }),
      true,
    );
  });

  it('documents discovery disabled message', () => {
    assert.match(filmmakingDiscoveryDisabledMessage(), /disabled/i);
    assert.match(filmmakingDiscoveryDisabledMessage(), /Submit/i);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runFilmmakingBrowserScrape } from './filmmakingBrowserScrape.js';
import { FILMMAKING_SCRAPE_DISABLED_CODE } from './filmmakingCollectionPolicy.js';

describe('runFilmmakingBrowserScrape production gate', () => {
  it('rejects when scrape policy is off (default)', async () => {
    const prev = process.env.FILMMAKING_BROWSER_SCRAPE_ENABLED;
    const prevNode = process.env.NODE_ENV;
    delete process.env.FILMMAKING_BROWSER_SCRAPE_ENABLED;
    process.env.NODE_ENV = 'test';
    try {
      await assert.rejects(
        () => runFilmmakingBrowserScrape({ limit: 1 }),
        (err: unknown) =>
          Boolean(
            err &&
              typeof err === 'object' &&
              (err as { code?: string }).code === FILMMAKING_SCRAPE_DISABLED_CODE,
          ),
      );
    } finally {
      if (prev === undefined) delete process.env.FILMMAKING_BROWSER_SCRAPE_ENABLED;
      else process.env.FILMMAKING_BROWSER_SCRAPE_ENABLED = prev;
      if (prevNode === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNode;
    }
  });
});

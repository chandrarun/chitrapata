/**
 * Filmmaking tutorial collection policy gates.
 * See docs/filmmaking-youtube-compliance-audit.md and
 * docs/filmmaking-youtube-api-use-case.md.
 */

export const FILMMAKING_DISCOVERY_DISABLED_CODE = 'FILMMAKING_DISCOVERY_DISABLED';
export const FILMMAKING_SCRAPE_DISABLED_CODE = 'FILMMAKING_SCRAPE_DISABLED';

/** Browser HTML scrape of youtube.com — never in production. */
export function isFilmmakingBrowserScrapeEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if ((env.NODE_ENV ?? '').toLowerCase() === 'production') return false;
  const flag = (env.FILMMAKING_BROWSER_SCRAPE_ENABLED ?? '').trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

/**
 * Official videos.list for a single admin-submitted video ID (use case A).
 * Off by default until operators confirm API terms.
 */
export function isFilmmakingYoutubeVideosListEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const flag = (env.FILMMAKING_YOUTUBE_VIDEOS_LIST_ENABLED ?? '').trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

/** Multi-channel search.list discovery — not approved for enablement. */
export function isFilmmakingYoutubeSearchDiscoveryEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  // Hard-off: do not honor env until product/legal approval is recorded.
  void env;
  return false;
}

export function filmmakingDiscoveryDisabledMessage(): string {
  return (
    'Filmmaking browser discovery is disabled. Submit public YouTube URLs via Admin → Filmmaking → Library. ' +
    'Multi-channel YouTube Data API search is not enabled (see docs/filmmaking-youtube-api-use-case.md).'
  );
}

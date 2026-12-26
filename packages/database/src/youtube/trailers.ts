/**
 * YouTube-only trailer discovery (no TMDB videos).
 *
 * 1. YouTube Data API v3 search (preferred) — enable on Google Cloud project
 * 2. Google CSE with site:youtube.com (fallback) — still returns YouTube video URLs
 */
import { youtubeThumbUrl, youtubeWatchUrl } from '../tmdb/client.ts';

export type YoutubeTrailerHit = {
  key: string;
  url: string;
  title: string;
  channelTitle?: string;
  via?: 'youtube_api' | 'google_cse';
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function youtubeApiKey(): string | null {
  return process.env.YOUTUBE_API_KEY?.trim() || process.env.GOOGLE_CSE_API_KEY?.trim() || null;
}

function cseCreds(): { key: string; cx: string } | null {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return null;
  return { key, cx };
}

export function hasYoutubeSearch(): boolean {
  return Boolean(youtubeApiKey() || cseCreds());
}

/** Once Data API reports disabled, skip it for the rest of the process. */
let youtubeDataApiDisabled = false;

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const m = u.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/);
      if (m?.[1]) return m[1];
    }
  } catch {
    /* ignore */
  }
  return null;
}

function scoreHit(title: string, movieTitle: string, year?: number | null): number {
  const t = title.toLowerCase();
  const m = movieTitle.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  let score = 0;
  if (t.includes('trailer')) score += 40;
  if (t.includes('official')) score += 25;
  if (t.includes('teaser')) score += 15;
  if (t.includes('kannada') || t.includes('sandalwood') || /[\u0C80-\u0CFF]/.test(title)) score += 20;
  if (m && t.includes(m)) score += 50;
  const tokens = m.split(' ').filter((w) => w.length > 2);
  for (const tok of tokens) {
    if (t.includes(tok)) score += 8;
  }
  if (year && t.includes(String(year))) score += 10;
  if (/song|lyric|audio|juke|promo interview|making|review|reaction/i.test(t)) score -= 40;
  return score;
}

/** `searched` is false when the provider could not run (no key, disabled API, network error). */
type ProviderResult = { hit: YoutubeTrailerHit | null; searched: boolean };

async function searchViaYoutubeDataApi(
  title: string,
  year?: number | null,
): Promise<ProviderResult> {
  const key = youtubeApiKey();
  if (!key || youtubeDataApiDisabled) return { hit: null, searched: false };

  // One query per movie — search.list costs 100 quota units each
  const queries = [
    `${title} ${year ?? ''} Kannada official trailer`.replace(/\s+/g, ' ').trim(),
  ];

  type YtItem = {
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string };
  };

  let best = null as { hit: YoutubeTrailerHit; score: number } | null;
  let searched = false;

  for (const q of queries) {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('maxResults', '8');
    url.searchParams.set('q', q);
    url.searchParams.set('key', key);
    url.searchParams.set('regionCode', 'IN');
    url.searchParams.set('relevanceLanguage', 'en');
    url.searchParams.set('safeSearch', 'moderate');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    let res: Response;
    try {
      res = await fetch(url, { signal: ctrl.signal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  ⚠ YouTube API failed: ${msg.slice(0, 120)}`);
      return { hit: best?.hit ?? null, searched };
    } finally {
      clearTimeout(timer);
    }

    const body = (await res.json().catch(() => ({}))) as {
      items?: YtItem[];
      error?: { message?: string; errors?: { reason?: string }[] };
    };
    const msg = body.error?.message ?? '';

    if (res.status === 403 || res.status === 429 || body.error) {
      if (
        /not been used|disabled|accessNotConfigured|are blocked|API_KEY_SERVICE_BLOCKED|permission denied/i.test(
          msg,
        )
      ) {
        youtubeDataApiDisabled = true;
        console.warn(
          '  ⚠ YouTube Data API search blocked/disabled on this key — falling back to Google CSE (YouTube URLs only).',
        );
        console.warn(
          '     Fix: Google Cloud → Credentials → API key → enable YouTube Data API v3 (or remove API restrictions).',
        );
        return { hit: null, searched: false };
      }
      if (/quota|rateLimitExceeded|dailyLimitExceeded/i.test(msg) || res.status === 429) {
        const err = new Error(`YOUTUBE_QUOTA: ${msg || `HTTP ${res.status}`}`);
        (err as Error & { code?: string }).code = 'YOUTUBE_QUOTA';
        throw err;
      }
      console.warn(`  ⚠ YouTube API: ${msg || `HTTP ${res.status}`}`);
      continue;
    }

    searched = true;
    for (const item of body.items ?? []) {
      const videoId = item.id?.videoId;
      const snTitle = item.snippet?.title?.trim();
      if (!videoId || !snTitle) continue;
      const s = scoreHit(snTitle, title, year);
      if (s < 30) continue;
      if (!best || s > best.score) {
        best = {
          score: s,
          hit: {
            key: videoId,
            url: youtubeWatchUrl(videoId),
            title: snTitle,
            channelTitle: item.snippet?.channelTitle,
            via: 'youtube_api',
          },
        };
      }
    }

    if (best && best.score >= 70) break;
    await sleep(150);
  }

  return { hit: best?.hit ?? null, searched };
}

async function searchViaGoogleCseYoutube(
  title: string,
  year?: number | null,
): Promise<ProviderResult> {
  const creds = cseCreds();
  if (!creds) return { hit: null, searched: false };

  const q = `"${title}" ${year ?? ''} Kannada trailer site:youtube.com`.replace(/\s+/g, ' ').trim();
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', creds.key);
  url.searchParams.set('cx', creds.cx);
  url.searchParams.set('q', q);
  url.searchParams.set('num', '8');
  url.searchParams.set('gl', 'in');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ Google CSE YouTube search failed: ${msg.slice(0, 100)}`);
    return { hit: null, searched: false };
  } finally {
    clearTimeout(timer);
  }

  const json = (await res.json().catch(() => ({}))) as {
    items?: { link: string; title?: string }[];
    error?: { message?: string };
  };
  if (!res.ok || json.error?.message) {
    const msg = json.error?.message ?? `HTTP ${res.status}`;
    if (/does not have the access|accessNotConfigured|PERMISSION_DENIED/i.test(msg)) {
      const err = new Error(`YOUTUBE_QUOTA: Google CSE unavailable — ${msg}`);
      (err as Error & { code?: string }).code = 'YOUTUBE_QUOTA';
      throw err;
    }
    if (/quota|limit/i.test(msg)) {
      const err = new Error(`YOUTUBE_QUOTA: ${msg}`);
      (err as Error & { code?: string }).code = 'YOUTUBE_QUOTA';
      throw err;
    }
    console.warn(`  ⚠ Google CSE: ${msg}`);
    return { hit: null, searched: false };
  }

  let best: { hit: YoutubeTrailerHit; score: number } | null = null;
  for (const it of json.items ?? []) {
    const videoId = youtubeIdFromUrl(it.link);
    const snTitle = (it.title ?? '').trim();
    if (!videoId) continue;
    const s = scoreHit(snTitle || it.link, title, year);
    if (s < 20) continue;
    if (!best || s > best.score) {
      best = {
        score: s,
        hit: {
          key: videoId,
          url: youtubeWatchUrl(videoId),
          title: snTitle || `${title} Trailer`,
          via: 'google_cse',
        },
      };
    }
  }
  return { hit: best?.hit ?? null, searched: true };
}

/**
 * Like `searchYoutubeTrailer`, but `searched: false` means no provider could run, so a null
 * hit is not evidence that the film has no trailer.
 */
export async function searchYoutubeTrailerDetailed(
  title: string,
  year?: number | null,
): Promise<ProviderResult> {
  if (!youtubeDataApiDisabled) {
    const viaApi = await searchViaYoutubeDataApi(title, year);
    if (viaApi.hit || (viaApi.searched && !youtubeDataApiDisabled)) return viaApi;
  }
  // API disabled/blocked, or no match from API when disabled mid-call
  if (youtubeDataApiDisabled) {
    return searchViaGoogleCseYoutube(title, year);
  }
  return { hit: null, searched: false };
}

/**
 * Search YouTube for a Kannada film trailer (always a youtube.com video URL).
 * Primary: YouTube Data API v3. If blocked/disabled: Google CSE site:youtube.com.
 */
export async function searchYoutubeTrailer(
  title: string,
  year?: number | null,
): Promise<YoutubeTrailerHit | null> {
  return (await searchYoutubeTrailerDetailed(title, year)).hit;
}

/**
 * Keyless public check via YouTube oEmbed. Returns null when YouTube could not be reached.
 */
export async function checkYoutubeVideoAvailable(
  videoId: string,
): Promise<{ available: boolean; title?: string; channelTitle?: string } | null> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(videoId))}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as { title?: string; author_name?: string };
      return { available: true, title: body.title, channelTitle: body.author_name };
    }
    if ([400, 401, 403, 404].includes(res.status)) return { available: false };
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** True when some trailer search provider is configured and not known to be blocked. */
export function youtubeTrailerSearchUsable(): boolean {
  if (youtubeApiKey() && !youtubeDataApiDisabled) return true;
  return Boolean(cseCreds());
}

export { youtubeThumbUrl, youtubeWatchUrl };

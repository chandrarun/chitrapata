/**
 * YouTube full-movie discovery (YouTube Data API v3 + optional CSE fallback).
 * Candidates are scored for feature-length films — never auto-approve.
 */
import { youtubeThumbUrl, youtubeWatchUrl } from '../tmdb/client.ts';
import { hasYoutubeSearch } from './trailers.ts';

export type YoutubeFullMovieHit = {
  key: string;
  url: string;
  title: string;
  channelTitle?: string;
  durationSeconds?: number | null;
  via?: 'youtube_api' | 'google_cse';
  score: number;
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

export function youtubeIdFromUrl(url: string): string | null {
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

export function youtubeEmbedUrl(key: string) {
  return `https://www.youtube.com/embed/${key}`;
}

/** Score candidate titles for full-movie likelihood (higher = better). */
export function scoreFullMovieHit(title: string, movieTitle: string, year?: number | null): number {
  const t = title.toLowerCase();
  const m = movieTitle.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  let score = 0;
  if (/full\s*movie|complete\s*movie|full\s*film/.test(t)) score += 50;
  if (t.includes('official')) score += 15;
  if (t.includes('kannada') || t.includes('sandalwood') || /[\u0C80-\u0CFF]/.test(title)) score += 20;
  if (m && t.includes(m)) score += 50;
  const tokens = m.split(' ').filter((w) => w.length > 2);
  for (const tok of tokens) {
    if (t.includes(tok)) score += 8;
  }
  if (year && t.includes(String(year))) score += 12;
  if (/trailer|teaser|promo|song|lyric|audio|juke|interview|making|review|reaction|shorts|clip|scene|mashup/i.test(t)) {
    score -= 60;
  }
  return score;
}

let youtubeDataApiDisabled = false;

async function fetchDurations(ids: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const key = youtubeApiKey();
  if (!key || !ids.length || youtubeDataApiDisabled) return map;
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'contentDetails');
  url.searchParams.set('id', ids.slice(0, 20).join(','));
  url.searchParams.set('key', key);
  try {
    const res = await fetch(url);
    const body = (await res.json().catch(() => ({}))) as {
      items?: { id?: string; contentDetails?: { duration?: string } }[];
    };
    for (const item of body.items ?? []) {
      if (!item.id || !item.contentDetails?.duration) continue;
      const secs = parseIso8601Duration(item.contentDetails.duration);
      if (secs != null) map.set(item.id, secs);
    }
  } catch {
    /* ignore */
  }
  return map;
}

function parseIso8601Duration(iso: string): number | null {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

async function searchViaYoutubeDataApi(
  title: string,
  year?: number | null,
): Promise<YoutubeFullMovieHit | null> {
  const key = youtubeApiKey();
  if (!key || youtubeDataApiDisabled) return null;

  const q = `${title} ${year ?? ''} Kannada full movie`.replace(/\s+/g, ' ').trim();
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', '10');
  url.searchParams.set('q', q);
  url.searchParams.set('key', key);
  url.searchParams.set('regionCode', 'IN');
  url.searchParams.set('relevanceLanguage', 'en');
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('videoEmbeddable', 'true');

  type YtItem = {
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string };
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ YouTube API failed: ${msg.slice(0, 120)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }

  const body = (await res.json().catch(() => ({}))) as {
    items?: YtItem[];
    error?: { message?: string };
  };
  const msg = body.error?.message ?? '';

  if (res.status === 403 || res.status === 429 || body.error) {
    if (/not been used|disabled|accessNotConfigured|are blocked|API_KEY_SERVICE_BLOCKED/i.test(msg)) {
      youtubeDataApiDisabled = true;
      console.warn('  ⚠ YouTube Data API blocked — falling back to Google CSE.');
      return null;
    }
    if (/quota|rateLimitExceeded|dailyLimitExceeded/i.test(msg) || res.status === 429) {
      const err = new Error(`YOUTUBE_QUOTA: ${msg || `HTTP ${res.status}`}`);
      (err as Error & { code?: string }).code = 'YOUTUBE_QUOTA';
      throw err;
    }
    console.warn(`  ⚠ YouTube API: ${msg || `HTTP ${res.status}`}`);
    return null;
  }

  const candidates: { id: string; title: string; channel?: string; score: number }[] = [];
  for (const item of body.items ?? []) {
    const videoId = item.id?.videoId;
    const snTitle = item.snippet?.title?.trim();
    if (!videoId || !snTitle) continue;
    const s = scoreFullMovieHit(snTitle, title, year);
    if (s < 40) continue;
    candidates.push({
      id: videoId,
      title: snTitle,
      channel: item.snippet?.channelTitle,
      score: s,
    });
  }
  if (!candidates.length) return null;

  const durations = await fetchDurations(candidates.map((c) => c.id));
  let best: YoutubeFullMovieHit | null = null;
  for (const c of candidates) {
    let s = c.score;
    const dur = durations.get(c.id);
    if (dur != null) {
      if (dur >= 3600) s += 25;
      else if (dur >= 2400) s += 10;
      else if (dur < 1200) s -= 40;
    }
    if (!best || s > best.score) {
      best = {
        key: c.id,
        url: youtubeWatchUrl(c.id),
        title: c.title,
        channelTitle: c.channel,
        durationSeconds: dur ?? null,
        via: 'youtube_api',
        score: s,
      };
    }
  }
  await sleep(150);
  return best && best.score >= 45 ? best : null;
}

async function searchViaGoogleCse(
  title: string,
  year?: number | null,
): Promise<YoutubeFullMovieHit | null> {
  const creds = cseCreds();
  if (!creds) return null;
  const q = `"${title}" ${year ?? ''} Kannada "full movie" site:youtube.com`.replace(/\s+/g, ' ').trim();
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
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }

  const json = (await res.json().catch(() => ({}))) as {
    items?: { link: string; title?: string }[];
    error?: { message?: string };
  };
  if (!res.ok || json.error?.message) return null;

  let best: YoutubeFullMovieHit | null = null;
  for (const it of json.items ?? []) {
    const videoId = youtubeIdFromUrl(it.link);
    const snTitle = (it.title ?? '').trim();
    if (!videoId) continue;
    const s = scoreFullMovieHit(snTitle || it.link, title, year);
    if (s < 40) continue;
    if (!best || s > best.score) {
      best = {
        key: videoId,
        url: youtubeWatchUrl(videoId),
        title: snTitle || `${title} Full Movie`,
        via: 'google_cse',
        score: s,
      };
    }
  }
  return best;
}

export async function searchYoutubeFullMovie(
  title: string,
  year?: number | null,
): Promise<YoutubeFullMovieHit | null> {
  if (!youtubeDataApiDisabled) {
    const viaApi = await searchViaYoutubeDataApi(title, year);
    if (viaApi) return viaApi;
  }
  if (youtubeDataApiDisabled || !youtubeApiKey()) {
    return searchViaGoogleCse(title, year);
  }
  return searchViaGoogleCse(title, year);
}

export { hasYoutubeSearch, youtubeThumbUrl, youtubeWatchUrl };

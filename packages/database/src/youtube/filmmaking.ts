/**
 * YouTube Data API helpers for Filmmaking Learning Hub discovery/metadata.
 * API-only (search.list + videos.list) — no browser scrape.
 * Pacing / quota handling aligned with fullMovies.ts.
 */
import { youtubeEmbedUrl, youtubeThumbUrl, youtubeWatchUrl } from '../tmdb/client.ts';
import { hasYoutubeSearch } from './trailers.ts';

export type FilmmakingYoutubeHit = {
  videoId: string;
  title: string;
  description: string;
  channelId?: string;
  channelTitle?: string;
  publishedAt?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  watchUrl: string;
  embedUrl: string;
};

/** Alias for callers that prefer SearchHit naming. */
export type FilmmakingYoutubeSearchHit = FilmmakingYoutubeHit;

export type FilmmakingYoutubeVideoMeta = FilmmakingYoutubeHit & {
  /** false when videos.list returns no item (deleted/private/restricted). */
  available: boolean;
  /**
   * false when neither videos.list nor oEmbed could answer (bad key, quota, network).
   * `available` is meaningless then — callers must not treat it as "removed".
   */
  checked: boolean;
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function youtubeApiKey(): string | null {
  return process.env.YOUTUBE_API_KEY?.trim() || process.env.GOOGLE_CSE_API_KEY?.trim() || null;
}

let youtubeDataApiDisabled = false;

export function hasFilmmakingYoutubeApi(): boolean {
  return hasYoutubeSearch() && Boolean(youtubeApiKey()) && !youtubeDataApiDisabled;
}

function parseIso8601Duration(iso: string): number | null {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

type YtErrorBody = { error?: { message?: string } };

function throwIfQuota(status: number, msg: string) {
  if (/quota|rateLimitExceeded|dailyLimitExceeded/i.test(msg) || status === 429) {
    const err = new Error(`YOUTUBE_QUOTA: ${msg || `HTTP ${status}`}`);
    (err as Error & { code?: string }).code = 'YOUTUBE_QUOTA';
    throw err;
  }
}

function handleApiError(status: number, msg: string): void {
  if (
    /not been used|disabled|accessNotConfigured|are blocked|API_KEY_SERVICE_BLOCKED|permission denied/i.test(msg)
  ) {
    youtubeDataApiDisabled = true;
    console.warn('  ⚠ YouTube Data API blocked for filmmaking helpers.');
    return;
  }
  throwIfQuota(status, msg);
  console.warn(`  ⚠ YouTube API: ${msg || `HTTP ${status}`}`);
}

type SnippetThumb = {
  high?: { url?: string };
  medium?: { url?: string };
  default?: { url?: string };
};

function pickThumb(thumbs: SnippetThumb | undefined, videoId: string): string {
  return thumbs?.high?.url ?? thumbs?.medium?.url ?? thumbs?.default?.url ?? youtubeThumbUrl(videoId);
}

async function fetchVideosList(
  ids: string[],
): Promise<
  Map<
    string,
    {
      title: string;
      description: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnailUrl: string;
      durationSeconds: number | null;
      available: boolean;
    }
  >
> {
  const map = new Map<
    string,
    {
      title: string;
      description: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnailUrl: string;
      durationSeconds: number | null;
      available: boolean;
    }
  >();
  const key = youtubeApiKey();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return map;

  for (let i = 0; key && !youtubeDataApiDisabled && i < unique.length; i += 20) {
    const batch = unique.slice(i, i + 20);
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.searchParams.set('part', 'snippet,contentDetails,status');
    url.searchParams.set('id', batch.join(','));
    url.searchParams.set('key', key);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    let res: Response;
    try {
      res = await fetch(url, { signal: ctrl.signal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  ⚠ YouTube videos.list failed: ${msg.slice(0, 120)}`);
      continue;
    } finally {
      clearTimeout(timer);
    }

    const body = (await res.json().catch(() => ({}))) as YtErrorBody & {
      items?: {
        id?: string;
        snippet?: {
          title?: string;
          description?: string;
          channelId?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: SnippetThumb;
        };
        contentDetails?: { duration?: string };
        status?: { privacyStatus?: string };
      }[];
    };
    const msg = body.error?.message ?? '';
    if (res.status === 403 || res.status === 429 || body.error) {
      handleApiError(res.status, msg);
      continue;
    }

    // A successful response that omits an id means the video is deleted or private.
    for (const id of batch) {
      map.set(id, {
        title: '',
        description: '',
        thumbnailUrl: youtubeThumbUrl(id),
        durationSeconds: null,
        available: false,
      });
    }
    for (const item of body.items ?? []) {
      if (!item.id) continue;
      const sn = item.snippet ?? {};
      const privacy = item.status?.privacyStatus;
      const available = privacy === 'public' || privacy === 'unlisted';
      map.set(item.id, {
        title: sn.title ?? '',
        description: sn.description ?? '',
        channelId: sn.channelId,
        channelTitle: sn.channelTitle,
        publishedAt: sn.publishedAt,
        thumbnailUrl: pickThumb(sn.thumbnails, item.id),
        durationSeconds: item.contentDetails?.duration
          ? parseIso8601Duration(item.contentDetails.duration)
          : null,
        available,
      });
    }
    await sleep(150);
  }

  for (const id of unique) {
    if (map.has(id)) continue;
    const o = await fetchOembed(id);
    if (o) map.set(id, o);
  }
  return map;
}

/**
 * Keyless availability check via YouTube oEmbed — used when videos.list is unusable.
 * Returns null when the answer is unknown (rate limit, server or network error).
 */
async function fetchOembed(videoId: string): Promise<{
  title: string;
  description: string;
  channelTitle?: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  available: boolean;
} | null> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(videoId))}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as { title?: string; author_name?: string };
      return {
        title: body.title ?? '',
        description: '',
        channelTitle: body.author_name,
        thumbnailUrl: youtubeThumbUrl(videoId),
        durationSeconds: null,
        available: true,
      };
    }
    // 401 = embedding disabled, 400/403/404 = removed, private or invalid id.
    if ([400, 401, 403, 404].includes(res.status)) {
      return {
        title: '',
        description: '',
        thumbnailUrl: youtubeThumbUrl(videoId),
        durationSeconds: null,
        available: false,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type SearchFilmmakingYoutubeOpts = {
  maxResults?: number;
  publishedAfter?: string;
  relevanceLanguage?: string;
  channelId?: string;
};

/**
 * Search YouTube for educational filmmaking content.
 * Uses search.list then videos.list for snippet + contentDetails (duration).
 * Second arg may be maxResults (number, default 5) or an options object.
 */
export async function searchFilmmakingYoutube(
  query: string,
  maxResultsOrOpts: number | SearchFilmmakingYoutubeOpts = 5,
): Promise<FilmmakingYoutubeHit[]> {
  const key = youtubeApiKey();
  if (!key || youtubeDataApiDisabled) return [];

  const q = query.trim();
  if (!q) return [];

  const opts: SearchFilmmakingYoutubeOpts =
    typeof maxResultsOrOpts === 'number'
      ? { maxResults: maxResultsOrOpts }
      : maxResultsOrOpts ?? {};
  const maxResults = Math.min(25, Math.max(1, opts.maxResults ?? 5));

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', String(maxResults));
  url.searchParams.set('q', q);
  url.searchParams.set('key', key);
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('relevanceLanguage', opts.relevanceLanguage ?? 'en');
  url.searchParams.set('videoEmbeddable', 'true');
  if (opts.publishedAfter) url.searchParams.set('publishedAfter', opts.publishedAfter);
  if (opts.channelId) url.searchParams.set('channelId', opts.channelId);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ YouTube search.list failed: ${msg.slice(0, 120)}`);
    return [];
  } finally {
    clearTimeout(timer);
  }

  const body = (await res.json().catch(() => ({}))) as YtErrorBody & {
    items?: {
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        description?: string;
        channelId?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: SnippetThumb;
      };
    }[];
  };
  const msg = body.error?.message ?? '';
  if (res.status === 403 || res.status === 429 || body.error) {
    handleApiError(res.status, msg);
    return [];
  }

  const searchHits: {
    videoId: string;
    title: string;
    description: string;
    channelId?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnailUrl: string;
  }[] = [];

  for (const item of body.items ?? []) {
    const videoId = item.id?.videoId;
    if (!videoId) continue;
    const sn = item.snippet ?? {};
    searchHits.push({
      videoId,
      title: sn.title ?? '',
      description: sn.description ?? '',
      channelId: sn.channelId,
      channelTitle: sn.channelTitle,
      publishedAt: sn.publishedAt,
      thumbnailUrl: pickThumb(sn.thumbnails, videoId),
    });
  }

  if (!searchHits.length) return [];

  const details = await fetchVideosList(searchHits.map((h) => h.videoId));
  await sleep(150);

  return searchHits.map((h) => {
    const d = details.get(h.videoId);
    return {
      videoId: h.videoId,
      title: d?.title || h.title,
      description: d?.description || h.description,
      channelId: d?.channelId ?? h.channelId,
      channelTitle: d?.channelTitle ?? h.channelTitle,
      publishedAt: d?.publishedAt ?? h.publishedAt ?? null,
      thumbnailUrl: d?.thumbnailUrl ?? h.thumbnailUrl,
      durationSeconds: d?.durationSeconds ?? null,
      watchUrl: youtubeWatchUrl(h.videoId),
      embedUrl: youtubeEmbedUrl(h.videoId),
    };
  });
}

/** Fetch metadata for a single YouTube video id via videos.list. */
export async function fetchYoutubeVideoMetadata(
  videoId: string,
): Promise<FilmmakingYoutubeVideoMeta | null> {
  const id = videoId.trim();
  if (!id) return null;
  const map = await fetchVideosList([id]);
  const d = map.get(id);
  if (!d) {
    return {
      videoId: id,
      title: '',
      description: '',
      publishedAt: null,
      thumbnailUrl: youtubeThumbUrl(id),
      durationSeconds: null,
      watchUrl: youtubeWatchUrl(id),
      embedUrl: youtubeEmbedUrl(id),
      available: false,
      checked: false,
    };
  }
  return {
    videoId: id,
    title: d.title,
    description: d.description,
    channelId: d.channelId,
    channelTitle: d.channelTitle,
    publishedAt: d.publishedAt ?? null,
    thumbnailUrl: d.thumbnailUrl,
    durationSeconds: d.durationSeconds,
    watchUrl: youtubeWatchUrl(id),
    embedUrl: youtubeEmbedUrl(id),
    available: d.available,
    checked: true,
  };
}

/** Batch metadata fetch (videos.list). */
export async function fetchFilmmakingYoutubeVideos(
  ids: string[],
): Promise<FilmmakingYoutubeVideoMeta[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  const map = await fetchVideosList(unique);
  return unique.map((videoId) => {
    const d = map.get(videoId);
    if (!d) {
      return {
        videoId,
        title: '',
        description: '',
        publishedAt: null,
        thumbnailUrl: youtubeThumbUrl(videoId),
        durationSeconds: null,
        watchUrl: youtubeWatchUrl(videoId),
        embedUrl: youtubeEmbedUrl(videoId),
        available: false,
        checked: false,
      };
    }
    return {
      videoId,
      title: d.title,
      description: d.description,
      channelId: d.channelId,
      channelTitle: d.channelTitle,
      publishedAt: d.publishedAt ?? null,
      thumbnailUrl: d.thumbnailUrl,
      durationSeconds: d.durationSeconds,
      watchUrl: youtubeWatchUrl(videoId),
      embedUrl: youtubeEmbedUrl(videoId),
      available: d.available,
      checked: true,
    };
  });
}

export { hasYoutubeSearch, youtubeWatchUrl, youtubeEmbedUrl, youtubeThumbUrl };

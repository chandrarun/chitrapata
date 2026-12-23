/**
 * Allowlisted filmmaking video URL parse → platform + external id + embed.
 * Only YouTube and Vimeo; arbitrary iframe hosts rejected.
 */

export type FilmmakingPlatform = 'YOUTUBE' | 'VIMEO';

export type ParsedFilmmakingUrl = {
  platform: FilmmakingPlatform;
  externalVideoId: string;
  videoUrl: string;
  embedUrl: string;
};

function youtubeIdFromUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'youtu.be') {
    const id = url.pathname.replace(/^\//, '').split('/')[0];
    return id && /^[\w-]{6,}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const v = url.searchParams.get('v');
    if (v && /^[\w-]{6,}$/.test(v)) return v;
    const m = url.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{6,})/);
    return m?.[1] ?? null;
  }
  return null;
}

function vimeoIdFromUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = url.pathname.match(/\/(?:video\/)?(\d+)/);
    return m?.[1] ?? null;
  }
  return null;
}

/** Privacy-enhanced YouTube embed host (still YouTube's official player). */
export function buildYoutubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function buildVimeoEmbedUrl(id: string): string {
  return `https://player.vimeo.com/video/${id}`;
}

export function buildYoutubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function buildVimeoWatchUrl(id: string): string {
  return `https://vimeo.com/${id}`;
}

/**
 * Parse allowlisted YouTube/Vimeo URL.
 * Returns normalized watch + embed URLs, or null for arbitrary hosts / invalid ids.
 */
export function parseAllowlistedVideoUrl(raw: string): ParsedFilmmakingUrl | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const yt = youtubeIdFromUrl(url);
  if (yt) {
    return {
      platform: 'YOUTUBE',
      externalVideoId: yt,
      videoUrl: buildYoutubeWatchUrl(yt),
      embedUrl: buildYoutubeEmbedUrl(yt),
    };
  }

  const vm = vimeoIdFromUrl(url);
  if (vm) {
    return {
      platform: 'VIMEO',
      externalVideoId: vm,
      videoUrl: buildVimeoWatchUrl(vm),
      embedUrl: buildVimeoEmbedUrl(vm),
    };
  }

  return null;
}

/** @deprecated Prefer parseAllowlistedVideoUrl */
export const parseFilmmakingUrl = parseAllowlistedVideoUrl;

export function isAllowlistedEmbedUrl(embedUrl: string | null | undefined): boolean {
  if (!embedUrl) return false;
  try {
    const u = new URL(embedUrl);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (
      (host === 'youtube.com' || host === 'youtube-nocookie.com') &&
      /^\/embed\/[\w-]+$/.test(u.pathname)
    ) {
      return true;
    }
    if (host === 'player.vimeo.com' && /^\/video\/\d+$/.test(u.pathname)) return true;
  } catch {
    return false;
  }
  return false;
}

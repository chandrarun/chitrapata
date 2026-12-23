import type { SocialPlatform } from './types.js';

const PLATFORM_HOST: Record<SocialPlatform, RegExp[]> = {
  INSTAGRAM: [/instagram\.com/i, /instagr\.am/i],
  FACEBOOK: [/facebook\.com/i, /fb\.com/i, /fb\.me/i],
  YOUTUBE: [/youtube\.com/i, /youtu\.be/i],
  X: [/twitter\.com/i, /x\.com/i],
  THREADS: [/threads\.net/i],
  WEBSITE: [],
};

/** Normalize profile URL for storage / uniqueness. */
export function normalizeProfileUrl(raw: string, platform?: SocialPlatform): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  url.hash = '';
  url.search = '';
  let host = url.hostname.replace(/^www\./i, '').toLowerCase();
  let path = url.pathname.replace(/\/+$/, '') || '';

  if (platform === 'INSTAGRAM' || /instagram\.com/i.test(host)) {
    host = 'instagram.com';
    path = path.replace(/^\/+/, '/');
  } else if (platform === 'X' || /twitter\.com|x\.com/i.test(host)) {
    host = 'x.com';
  } else if (platform === 'FACEBOOK' || /facebook\.com|fb\.com/i.test(host)) {
    host = 'facebook.com';
  } else if (platform === 'YOUTUBE' || /youtube\.com|youtu\.be/i.test(host)) {
    host = 'youtube.com';
  } else if (platform === 'THREADS' || /threads\.net/i.test(host)) {
    host = 'threads.net';
  }

  return `https://${host}${path}`.toLowerCase();
}

export function detectPlatform(url: string): SocialPlatform | null {
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
    for (const [platform, patterns] of Object.entries(PLATFORM_HOST) as [SocialPlatform, RegExp[]][]) {
      if (platform === 'WEBSITE') continue;
      if (patterns.some((re) => re.test(host))) return platform;
    }
    return 'WEBSITE';
  } catch {
    return null;
  }
}

export function extractHandle(url: string, platform: SocialPlatform): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const parts = u.pathname.split('/').filter(Boolean);
    if (!parts.length) return null;
    if (platform === 'YOUTUBE') {
      const at = parts.find((p) => p.startsWith('@'));
      if (at) return at.replace(/^@/, '');
      if (parts[0] === 'channel' || parts[0] === 'c' || parts[0] === 'user') return parts[1] ?? null;
      return parts[0]?.replace(/^@/, '') ?? null;
    }
    if (platform === 'WEBSITE') return u.hostname.replace(/^www\./, '');
    return parts[0]?.replace(/^@/, '') ?? null;
  } catch {
    return null;
  }
}

export function personSocialAliases(person: {
  nameEn: string;
  nameKn?: string | null;
  aliases?: string[];
}): string[] {
  const out: string[] = [];
  const push = (v?: string | null) => {
    const t = v?.trim();
    if (!t) return;
    if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  };
  push(person.nameEn);
  push(person.nameKn);
  for (const a of person.aliases ?? []) push(a);
  // Light transliteration variants for common spelling drift
  const en = person.nameEn.trim();
  if (/sh/i.test(en)) push(en.replace(/sh/gi, 's').replace(/Sh/g, 'S'));
  if (/\bshetty\b/i.test(en)) push(en.replace(/\bShetty\b/g, 'Shetti'));
  push(`${en} Actor`);
  push(`${en} Director`);
  return out;
}

export function discoveryQueries(aliases: string[], platformLabel: string): string[] {
  return aliases.slice(0, 6).flatMap((a) => [`"${a}" ${platformLabel}`, `"${a}"`]);
}

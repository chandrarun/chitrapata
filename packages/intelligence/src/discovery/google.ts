/**
 * Google discovery — find Kannada films actually in production in the current year.
 *
 * Primary (no key): Google News RSS (official public feed)
 * Optional: Programmable Search / Custom Search JSON API when
 *   GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX are set
 *
 * Evidence-only discovery source — never sole authority for canonical facts.
 */

import type { PrismaClient } from '@prisma/client';
import type { DiscoveredFilm } from './tmdb.js';
import { interpretProductionPhrase } from '../services/kannadaClassifier.js';
import { normalizeText } from '../utils/normalize.js';

export type GoogleDiscoveredFilm = DiscoveredFilm & {
  productionStatusHint?: string | null;
  discoverySnippet?: string | null;
  publishedAt?: string | null;
};

const GOOGLE_SOURCE_NAME = 'Google';
const GOOGLE_NEWS_SOURCE_NAME = 'Google News';

/** Queries aimed at films currently in production this year (Sandalwood / Kannada). */
export function googleProductionQueries(year: number): string[] {
  return [
    `Kannada film shooting ${year}`,
    `Kannada movie production ${year}`,
    `Sandalwood film shooting starts ${year}`,
    `Kannada film wrap shooting ${year}`,
    `Kannada film post production ${year}`,
    `ಕನ್ನಡ ಚಿತ್ರ ಶೂಟಿಂಗ್ ${year}`,
    `"Kannada" film announced ${year} release`,
  ];
}

type RssItem = {
  title: string;
  link: string;
  pubDate?: string;
  description?: string;
  source?: string;
};

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = decodeXml((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim());
    const link = decodeXml(
      (block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
        block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ??
        '')
        .trim(),
    );
    const pubDate = decodeXml((block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '').trim());
    const description = decodeXml(
      (block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '').trim(),
    );
    const source = decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '').trim());
    if (title && link) items.push({ title, link, pubDate, description, source });
  }
  return items;
}

/** Official trailer / teaser / poster / song release announcements. */
const MEDIA_RELEASE_RE =
  /\b(?:official\s+)?(?:trailer|teaser|poster|lyric\s+video|music\s+video|promo)\b/i;

/** Filming / production commencement or wrap signals (not title-specific). */
const PRODUCTION_COMMENCEMENT_RE =
  /\b(?:begins?|starts?|commences?|kicks?\s+off)\s+(?:shooting|filming|cameras)|(?:wraps?|wrapped|completes?)\s+(?:shooting|filming|shoot)|goes?\s+on\s+floors|cameras?\s+roll\b/i;

/**
 * True when the headline announces an official trailer, teaser, poster, or similar media drop.
 */
export function isOfficialMediaReleaseHeadline(headline: string): boolean {
  return MEDIA_RELEASE_RE.test(headline);
}

/**
 * True when the headline reports shooting / floors / wrap (production commencement evidence).
 */
export function isProductionCommencementHeadline(headline: string): boolean {
  return PRODUCTION_COMMENCEMENT_RE.test(headline);
}

function isNoiseFilmTitle(title: string): boolean {
  return /^(?:ott|ott\s+release|release|date|streaming|review|box\s+office|trailer|teaser|poster|news|cinema)$/i.test(
    title,
  );
}

function cleanExtractedTitle(raw: string): string | null {
  const cleaned = raw
    .replace(/^(?:the\s+)?(?:kannada\s+)?(?:film|movie)\s+/i, '')
    .replace(/\s+(?:kannada\s+)?(?:film|movie)$/i, '')
    .replace(/^golden\s+star\s+/i, '')
    .replace(/\s*[-–|:].*$/, '')
    .replace(
      /\s+(?:starring|featuring|opposite|directed\s+by|produced\s+by|with|and)\s+.+$/i,
      '',
    )
    .replace(
      /\s+(?:starts?|begins?|commences?|wraps?|goes?\s+on|enters?|to\s+release|release\s+date|on\s+floors).*$/i,
      '',
    )
    .replace(/['"“”‘’]/g, '')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 60 || /^\d+$/.test(cleaned)) return null;
  // Reject person-shaped leading captures mistaken for titles when followed by shooting-for.
  if (/^(?:actor|actress|star|hero|heroine)\b/i.test(cleaned)) return null;
  if (isNoiseFilmTitle(cleaned)) return null;
  return cleaned;
}

/**
 * "Life Today Movie OTT Release Date: …" / "Title Film Review: …"
 * Title comes BEFORE the Movie/Film + meta keyword — not after bare "Movie".
 */
function extractTitleBeforeMovieMeta(text: string): string | null {
  const m = text.match(
    /^(.{2,60}?)\s+(?:movie|film)\s+(?:ott(?:\s+release)?|release\s+date|review|box\s+office|trailer|teaser|poster)\b/i,
  );
  if (!m?.[1]) return null;
  const cleaned = cleanExtractedTitle(m[1]);
  // “New Kannada Movie Trailer…” is not a film title.
  if (
    cleaned &&
    /^(?:new\s+)?(?:kannada|sandalwood|indian|latest|upcoming)(?:\s+cinema)?$/i.test(cleaned)
  ) {
    return null;
  }
  return cleaned;
}

/**
 * Title after qualified "(Kannada|Sandalwood) film/movie …".
 * Bare "Movie X" is skipped when the headline is "Title Movie OTT/Release Date…" meta phrasing.
 * e.g. "… Shivarajkumar's Kannada film A For Anand"
 */
function extractTitleAfterFilmMarker(text: string): string | null {
  const qualified = text.match(
    /\b(?:kannada|sandalwood)\s+(?:film|movie)\s+['"“”‘’]?([^'"“”‘’|]+?)['"“”‘’]?(?:\s*[-–|].*)?$/i,
  );
  if (qualified?.[1]) {
    const cleaned = cleanExtractedTitle(qualified[1]);
    if (cleaned) return cleaned;
  }

  // Bare film/movie after a title is often SEO meta ("… Movie OTT Release Date") — do not treat as film marker.
  if (/\b(?:movie|film)\s+(?:ott|release\s+date|review|box\s+office)\b/i.test(text)) {
    return null;
  }

  const bare = text.match(
    /\b(?:film|movie)\s+['"“”‘’]?([^'"“”‘’|]+?)['"“”‘’]?(?:\s*[-–|].*)?$/i,
  );
  if (!bare?.[1]) return null;
  return cleanExtractedTitle(bare[1]);
}

/**
 * "… titled / title: TITLE …"
 */
function extractTitledFilm(text: string): string | null {
  const m = text.match(
    /\b(?:titled|title(?:d)?\s+as|title[:\s]+)\s*['"“”‘’]?([^'"“”‘’|,]+?)['"“”‘’]?(?:\s+(?:goes?|starts?|begins?|wraps?|on\s+floors|release|to\s+hit).*)?$/i,
  );
  if (!m?.[1]) return null;
  return cleanExtractedTitle(m[1]);
}

/**
 * Extract a likely film title from a news headline.
 * Conservative — returns null when unsure (avoids fabricating titles).
 */
export function extractFilmTitleFromHeadline(headline: string): string | null {
  const original = headline.trim();

  // Media announcements first — do NOT strip at the first dash (that would drop "Official Trailer").
  // e.g. "Sankeerthana - Official Trailer | Kannada Movie News - The Times of India"
  if (isOfficialMediaReleaseHeadline(original)) {
    const mediaTitle = original.match(
      /^(.{2,60}?)\s*[-–|:]\s*(?:official\s+)?(?:trailer|teaser|poster|lyric\s+video|music\s+video|promo)\b/i,
    );
    if (mediaTitle?.[1]) {
      const cleaned = cleanExtractedTitle(mediaTitle[1]);
      if (cleaned) return cleaned;
    }
    const quotedMedia = original.match(/['"“”‘’]([^'"“”‘’]{2,80})['"“”‘’]/);
    if (quotedMedia?.[1] && !/kannada|sandalwood|film|movie|cinema|trailer|teaser/i.test(quotedMedia[1])) {
      return quotedMedia[1].trim();
    }
  }

  let t = original
    .replace(/\s*[-–|].*$/, '') // drop trailing " - Source" / pipe segments
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();

  // "Title Movie OTT Release Date" before bare "movie …" marker (avoids title=OTT).
  const beforeMeta = extractTitleBeforeMovieMeta(t) ?? extractTitleBeforeMovieMeta(original);
  if (beforeMeta) return beforeMeta;

  // Prefer qualified Kannada/Sandalwood film/movie marker and "titled X".
  const afterFilm = extractTitleAfterFilmMarker(t) ?? extractTitleAfterFilmMarker(original);
  if (afterFilm) return afterFilm;

  const titled = extractTitledFilm(t) ?? extractTitledFilm(original);
  if (titled) return titled;

  // "'Title' starts shooting" / "Title wraps shooting"
  const quoted = t.match(/['"“”‘’]([^'"“”‘’]{2,80})['"“”‘’]/);
  if (quoted?.[1] && !/kannada|sandalwood|film|movie|cinema/i.test(quoted[1])) {
    return quoted[1].trim();
  }

  // Person-led "begins/starts shooting for … film TITLE" — do NOT treat the person as the title.
  // "Pinaka starts shooting for Dasara release" is title-led (festival/release target), not person-led.
  const personLedShootingFor =
    /\b(?:begins?|starts?|commences?|kicks?\s+off)\s+(?:shooting|filming)\s+for\b/i.test(t) &&
    (/\b(?:kannada\s+)?(?:film|movie)\b/i.test(t) ||
      /(?:'s|’s)\s+(?:kannada\s+)?(?:film|movie|next)\b/i.test(t));

  // When person-led (shooting for … film TITLE), skip leading-subject patterns.
  // When title-led ("Pinaka starts shooting for Dasara release"), allow them.
  const patterns: RegExp[] = personLedShootingFor
    ? [
        /(?:kannada\s+(?:film|movie)|sandalwood)\s+['"“”]?(.{2,60}?)['"“”]?\s+(?:starts|wraps|enters|release)/i,
        /^(.{2,50}?):\s+(?:shooting|production|release)/i,
      ]
    : [
        /^(.{2,60}?)\s+(?:starts?|commences?|begins?|kicks?\s+off)\s+(?:shooting|filming|cameras)/i,
        /^(.{2,60}?)\s+(?:wraps?|wrapped|completes?|completed)\s+(?:shooting|filming|shoot)/i,
        /^(.{2,60}?)\s+(?:enters?|goes?\s+into|in)\s+(?:pre-?production|production|post-?production)/i,
        /^(.{2,60}?)\s+(?:release\s+date|to\s+release|set\s+to\s+release)/i,
        /(?:kannada\s+(?:film|movie)|sandalwood)\s+['"“”]?(.{2,60}?)['"“”]?\s+(?:starts|wraps|enters|release)/i,
        /^(.{2,50}?):\s+(?:shooting|production|release)/i,
      ];

  for (const re of patterns) {
    const m = t.match(re);
    const raw = m?.[1]?.trim();
    if (!raw) continue;
    const cleaned = cleanExtractedTitle(raw);
    if (cleaned) return cleaned;
  }

  return null;
}

function mentionsKannadaCinema(text: string): boolean {
  return /kannada|sandalwood|ಕನ್ನಡ|sandal\s*wood/i.test(text);
}

function isProductionRelevant(text: string, year: number): boolean {
  const n = normalizeText(text);
  const hasYear = n.includes(String(year)) || n.includes(String(year - 1));
  const hasProd =
    /shoot|filming|production|pre production|post production|wrap|cameras roll|announced|release date|ಶೂಟಿಂಗ್|ನಿರ್ಮಾಣ|ರಿಲೀಸ್/.test(
      n + text,
    );
  return hasProd && (hasYear || /upcoming|currently|on floors|on set/.test(n));
}

async function fetchGoogleNewsRss(query: string): Promise<RssItem[]> {
  const url = new URL('https://news.google.com/rss/search');
  url.searchParams.set('q', query);
  url.searchParams.set('hl', 'en-IN');
  url.searchParams.set('gl', 'IN');
  url.searchParams.set('ceid', 'IN:en');
  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'ChitrapataCinemaIntelligence/0.1 (production discovery)',
      Accept: 'application/rss+xml, application/xml, text/xml, */*',
    },
  });
  if (!res.ok) throw new Error(`Google News RSS failed (${res.status})`);
  const xml = await res.text();
  return parseRssItems(xml);
}

type CseItem = { title: string; link: string; snippet?: string };

async function fetchGoogleCse(query: string, year: number): Promise<CseItem[]> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return [];

  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', query);
  url.searchParams.set('num', '10');
  url.searchParams.set('dateRestrict', `y1`); // last year of results
  url.searchParams.set('lr', 'lang_en');
  url.searchParams.set('gl', 'in');

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google CSE failed (${res.status}): ${body.slice(0, 160)}`);
  }
  const json = (await res.json()) as { items?: CseItem[] };
  return (json.items ?? []).filter((it) =>
    isProductionRelevant(`${it.title} ${it.snippet ?? ''}`, year),
  );
}

function toCandidate(
  title: string,
  link: string,
  snippet: string,
  sourceName: string,
  publishedAt?: string,
): GoogleDiscoveredFilm | null {
  const filmTitle = extractFilmTitleFromHeadline(title) ?? extractFilmTitleFromHeadline(snippet);
  if (!filmTitle) return null;
  if (!mentionsKannadaCinema(`${title} ${snippet}`) && sourceName === GOOGLE_SOURCE_NAME) {
    // CSE may return broader web; require Kannada signal
    if (!mentionsKannadaCinema(`${title} ${snippet}`)) return null;
  }

  return {
    title: filmTitle,
    alternateTitles: [],
    releaseDate: null,
    originalLanguage: mentionsKannadaCinema(`${title} ${snippet}`) ? 'kn' : null,
    overview: snippet.slice(0, 400) || null,
    discoveryUrl: link,
    sourceName,
    sourceType: 'DISCOVERY_ONLY',
    productionStatusHint: interpretProductionPhrase(`${title}. ${snippet}`),
    discoverySnippet: snippet.slice(0, 500),
    publishedAt: publishedAt || null,
  };
}

/**
 * Discover Kannada films reportedly in production / shooting / wrapping in `year`.
 */
export async function discoverInProductionFromGoogle(opts: {
  year?: number;
  maxQueries?: number;
}): Promise<{
  candidates: GoogleDiscoveredFilm[];
  sourcesChecked: number;
  errors: string[];
  queriesRun: string[];
}> {
  const year = opts.year ?? new Date().getFullYear();
  const queries = googleProductionQueries(year).slice(0, opts.maxQueries ?? 7);
  const errors: string[] = [];
  const queriesRun: string[] = [];
  const byKey = new Map<string, GoogleDiscoveredFilm>();
  let sourcesChecked = 0;

  // ── Google News RSS (always attempted) ─────────────────────────────────
  sourcesChecked += 1;
  for (const q of queries) {
    queriesRun.push(q);
    try {
      const items = await fetchGoogleNewsRss(q);
      for (const item of items) {
        const blob = `${item.title} ${item.description ?? ''}`;
        if (!isProductionRelevant(blob, year) && !mentionsKannadaCinema(blob)) continue;
        if (!mentionsKannadaCinema(blob)) continue;
        const c = toCandidate(
          item.title,
          item.link,
          item.description ?? item.title,
          GOOGLE_NEWS_SOURCE_NAME,
          item.pubDate,
        );
        if (!c) continue;
        const key = normalizeText(c.title);
        if (!byKey.has(key)) byKey.set(key, c);
      }
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      errors.push(`Google News RSS [${q}]: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // ── Optional Custom Search ─────────────────────────────────────────────
  if (process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim()) {
    sourcesChecked += 1;
    for (const q of queries.slice(0, 4)) {
      try {
        const items = await fetchGoogleCse(q, year);
        for (const item of items) {
          const c = toCandidate(
            item.title,
            item.link,
            item.snippet ?? item.title,
            GOOGLE_SOURCE_NAME,
          );
          if (!c) continue;
          const key = normalizeText(c.title);
          if (!byKey.has(key)) byKey.set(key, c);
        }
        await new Promise((r) => setTimeout(r, 300));
      } catch (e) {
        errors.push(`Google CSE [${q}]: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  return {
    candidates: [...byKey.values()],
    sourcesChecked,
    errors,
    queriesRun,
  };
}

export async function ensureGoogleSources(prisma: PrismaClient) {
  const seeds = [
    {
      name: GOOGLE_NEWS_SOURCE_NAME,
      url: 'https://news.google.com',
      type: 'DISCOVERY_ONLY' as const,
      priority: 5,
      reliabilityScore: 0.45,
    },
    {
      name: GOOGLE_SOURCE_NAME,
      url: 'https://developers.google.com/custom-search',
      type: 'DISCOVERY_ONLY' as const,
      priority: 5,
      reliabilityScore: 0.4,
    },
  ];

  const out = [];
  for (const s of seeds) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      out.push(
        await prisma.source.update({
          where: { id: existing.id },
          data: {
            url: s.url,
            type: s.type,
            priority: s.priority,
            reliability: s.reliabilityScore,
            reliabilityScore: s.reliabilityScore,
            official: false,
            verified: true,
            language: 'en',
            active: true,
            enabled: true,
            crawlAllowed: true,
          },
        }),
      );
    } else {
      out.push(
        await prisma.source.create({
          data: {
            name: s.name,
            url: s.url,
            type: s.type,
            priority: s.priority,
            reliability: s.reliabilityScore,
            reliabilityScore: s.reliabilityScore,
            official: false,
            verified: true,
            language: 'en',
            active: true,
            enabled: true,
            crawlAllowed: true,
          },
        }),
      );
    }
  }
  return out;
}

/**
 * Discover Kannada film actors & actresses from Google (News RSS + optional CSE).
 * Evidence-only — names are candidates until TMDB / Wikidata confirm.
 *
 * Social profile URLs are public page links only (no login scrape).
 */

import type { PrismaClient } from '@prisma/client';
import { normalizeText } from '../utils/normalize.js';

export type DiscoveredPerson = {
  name: string;
  roleHint: 'ACTOR' | 'ACTRESS' | 'UNKNOWN';
  discoveryUrl: string;
  sourceName: string;
  snippet?: string | null;
  publishedAt?: string | null;
};

const NEWS_SOURCE = 'Google News';
const WEB_SOURCE = 'Google';
const UA = 'ChitrapataPeopleDiscovery/0.1 (Kannada cinema)';

export function googlePeopleQueries(): string[] {
  return [
    'Kannada actor interview',
    'Kannada actress interview',
    'Sandalwood star photo',
    'Kannada film actor new look',
    'Kannada heroine photoshoot',
    'ಕನ್ನಡ ನಟ ನಟಿ',
    'Kannada cinema cast announcement',
  ];
}

type RssItem = {
  title: string;
  link: string;
  pubDate?: string;
  description?: string;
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
    if (title && link) items.push({ title, link, pubDate, description });
  }
  return items;
}

function mentionsKannadaCinema(text: string): boolean {
  return /kannada|sandalwood|ಕನ್ನಡ|sandal\s*wood/i.test(text);
}

function roleHintFromText(text: string): DiscoveredPerson['roleHint'] {
  if (/actress|heroine|ನಟಿ/i.test(text)) return 'ACTRESS';
  if (/actor|hero|ನಟ\b/i.test(text)) return 'ACTOR';
  return 'UNKNOWN';
}

/**
 * Pull a likely person name from an entertainment headline.
 * Conservative — skips quotes that look like dialogue and generic phrases.
 */
/** Title-Case name token — never combine with the /i flag ([A-Z] would match verbs). */
const PERSON_NAME_TOKEN = String.raw`[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3}`;

/**
 * Extract all identifiable person names from a cinema headline (deduped, order preserved).
 * Shared pipeline helper — not title-specific.
 */
export function extractPersonNamesFromHeadline(headline: string): string[] {
  const t = headline
    .replace(/\s*[-–|].*$/, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();

  const found: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string | undefined | null) => {
    if (!raw) return;
    const cleaned = cleanPersonName(raw);
    if (!cleaned || isNoisePersonName(cleaned)) return;
    if (cleaned.length < 2 || cleaned.length > 50) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push(cleaned);
  };

  push(
    t.match(
      new RegExp(
        `^(${PERSON_NAME_TOKEN})\\s+(?:begins?|starts?|commences?|kicks?\\s+off|joins?|to\\s+star|cast\\s+in|wraps?)\\b`,
      ),
    )?.[1],
  );

  push(
    t.match(
      new RegExp(
        `\\b(${PERSON_NAME_TOKEN})(?:'s|’s)\\s+(?:(?:Kannada|kannada)\\s+)?(?:Film|film|Movie|movie|Next|next)\\b`,
      ),
    )?.[1],
  );

  push(
    t.match(
      new RegExp(`\\b(?:starring|featuring|opposite|Starring|Featuring|Opposite)\\s+(${PERSON_NAME_TOKEN})\\b`),
    )?.[1],
  );

  for (const re of [
    new RegExp(`^(${PERSON_NAME_TOKEN})\\s*[:\\-–]\\s+`),
    new RegExp(
      `^(${PERSON_NAME_TOKEN})\\s+(?:opens?\\s+up|speaks|says|reveals|shares|poses|stuns?|graces|calls?\\s+out)\\b`,
    ),
    new RegExp(
      `^(${PERSON_NAME_TOKEN})\\s+(?:new\\s+look|photoshoot|photo\\s+shoot|latest\\s+photos)\\b`,
    ),
    new RegExp(
      `\\b(?:Actor|Actress|Star|Hero|Heroine|actor|actress|star|hero|heroine)\\s+(${PERSON_NAME_TOKEN})\\b`,
    ),
    new RegExp(`^(${PERSON_NAME_TOKEN})\\s+(?:to\\s+star|joins?|cast\\s+in)\\b`),
  ]) {
    push(t.match(re)?.[1]);
  }

  push(t.match(new RegExp(`['"“”‘’](${PERSON_NAME_TOKEN})['"“”‘’]`))?.[1]);

  return found;
}

export function extractPersonNameFromHeadline(headline: string): string | null {
  return extractPersonNamesFromHeadline(headline)[0] ?? null;
}

function cleanPersonName(raw: string): string {
  return raw
    .replace(/\s+(?:on|about|in|with|for)\s+.+$/i, '')
    .replace(/\s+(?:interview|photoshoot|photo\s+shoot|new\s+look|latest\s+photos?)$/i, '')
    .replace(/^(?:Actor|Actress|Star|Hero|Heroine)\s+/i, '')
    .trim();
}

function isNoisePersonName(raw: string): boolean {
  if (/^(Kannada|Sandalwood|Film|Movie|Cinema|Indian|This|That|As|I|We|They|Powder|Should)$/i.test(raw)) {
    return true;
  }
  // Reject phrase-like extractions (too many lowercase function words)
  if (/\b(as|long|doesn|can|now|pick|that|excite|me|profession|should|like|water|career)\b/i.test(raw)) {
    return true;
  }
  if (raw.split(/\s+/).length > 4) return true;
  // Require Title Case tokens
  if (!/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*$/.test(raw)) return true;
  return false;
}

async function fetchGoogleNewsRss(query: string): Promise<RssItem[]> {
  const url = new URL('https://news.google.com/rss/search');
  url.searchParams.set('q', query);
  url.searchParams.set('hl', 'en-IN');
  url.searchParams.set('gl', 'IN');
  url.searchParams.set('ceid', 'IN:en');
  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml, */*' },
  });
  if (!res.ok) throw new Error(`Google News RSS failed (${res.status})`);
  return parseRssItems(await res.text());
}

type CseItem = { title: string; link: string; snippet?: string };

async function fetchGoogleCse(query: string): Promise<CseItem[]> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return [];

  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', query);
  url.searchParams.set('num', '8');
  url.searchParams.set('gl', 'in');
  url.searchParams.set('lr', 'lang_en');

  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google CSE failed (${res.status}): ${body.slice(0, 160)}`);
  }
  const json = (await res.json()) as { items?: CseItem[] };
  return json.items ?? [];
}

function toCandidate(
  title: string,
  link: string,
  snippet: string,
  sourceName: string,
  publishedAt?: string,
): DiscoveredPerson | null {
  const blob = `${title} ${snippet}`;
  if (!mentionsKannadaCinema(blob) && sourceName === WEB_SOURCE) return null;
  const name = extractPersonNameFromHeadline(title) ?? extractPersonNameFromHeadline(snippet);
  if (!name) return null;
  return {
    name,
    roleHint: roleHintFromText(blob),
    discoveryUrl: link,
    sourceName,
    snippet: snippet.slice(0, 400) || null,
    publishedAt: publishedAt || null,
  };
}

export async function discoverKannadaPeopleFromGoogle(opts?: {
  maxQueries?: number;
}): Promise<{
  candidates: DiscoveredPerson[];
  sourcesChecked: number;
  errors: string[];
  queriesRun: string[];
}> {
  const queries = googlePeopleQueries().slice(0, opts?.maxQueries ?? 7);
  const errors: string[] = [];
  const queriesRun: string[] = [];
  const byKey = new Map<string, DiscoveredPerson>();
  let sourcesChecked = 0;

  sourcesChecked += 1;
  for (const q of queries) {
    queriesRun.push(q);
    try {
      const items = await fetchGoogleNewsRss(q);
      for (const item of items) {
        const blob = `${item.title} ${item.description ?? ''}`;
        if (!mentionsKannadaCinema(blob) && !/actor|actress|ನಟ|ನಟಿ/i.test(blob)) continue;
        const c = toCandidate(
          item.title,
          item.link,
          item.description ?? item.title,
          NEWS_SOURCE,
          item.pubDate,
        );
        if (!c) continue;
        const key = normalizeText(c.name);
        if (!byKey.has(key)) byKey.set(key, c);
      }
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      errors.push(`Google News RSS [${q}]: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim()) {
    sourcesChecked += 1;
    for (const q of queries.slice(0, 4)) {
      try {
        const items = await fetchGoogleCse(q);
        for (const item of items) {
          const c = toCandidate(item.title, item.link, item.snippet ?? item.title, WEB_SOURCE);
          if (!c) continue;
          const key = normalizeText(c.name);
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

export async function ensurePeopleDiscoverySources(prisma: PrismaClient) {
  const seeds = [
    {
      name: NEWS_SOURCE,
      url: 'https://news.google.com',
      type: 'DISCOVERY_ONLY' as const,
      priority: 5,
      reliabilityScore: 0.4,
    },
    {
      name: WEB_SOURCE,
      url: 'https://developers.google.com/custom-search',
      type: 'DISCOVERY_ONLY' as const,
      priority: 5,
      reliabilityScore: 0.35,
    },
  ];
  for (const s of seeds) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      await prisma.source.update({
        where: { id: existing.id },
        data: {
          url: s.url,
          type: s.type,
          priority: s.priority,
          reliability: s.reliabilityScore,
          reliabilityScore: s.reliabilityScore,
          active: true,
          enabled: true,
        },
      });
    } else {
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
      });
    }
  }
}

/**
 * Kannada cinema news discovery — Google News RSS (+ optional CSE).
 * Evidence feed for the News Agent; persistence happens in newsRunner.
 */

import type { NewsCategory } from '@prisma/client';
import { normalizeText } from '../utils/normalize.js';
import { extractFilmTitleFromHeadline } from './google.js';
import {
  extractPersonNameFromHeadline,
  extractPersonNamesFromHeadline,
} from './people.js';

export type NewsRssItem = {
  title: string;
  link: string;
  publishedAt: string | null;
  sourceName: string | null;
  summary: string | null;
  imageUrl: string | null;
  feedId: string;
};

export type NewsFeedSource = {
  id: string;
  label: string;
  url: string;
};

const UA = 'ChitrapataNewsAgent/1.0 (Kannada cinema; news ingest)';

/** Default public sources collected when the News Agent starts. */
export function defaultNewsFeedSources(): NewsFeedSource[] {
  return [
    {
      id: 'google-en',
      label: 'Google News',
      url: 'https://news.google.com/rss/search?q=Kannada+cinema+OR+Sandalwood+film+OR+%22Kannada+movie%22&hl=en-IN&gl=IN&ceid=IN:en',
    },
    {
      id: 'google-kn',
      label: 'Google News (ಕನ್ನಡ)',
      url: 'https://news.google.com/rss/search?q=%E0%B2%95%E0%B2%A8%E0%B3%8D%E0%B2%A8%E0%B2%A1+%E0%B2%9A%E0%B2%BF%E0%B2%A4%E0%B3%8D%E0%B2%B0&hl=kn-IN&gl=IN&ceid=IN:kn',
    },
    {
      id: 'google-release',
      label: 'Google News — releases',
      url: 'https://news.google.com/rss/search?q=Kannada+film+trailer+OR+release+OR+shooting&hl=en-IN&gl=IN&ceid=IN:en',
    },
    {
      id: 'google-cast',
      label: 'Google News — cast',
      url: 'https://news.google.com/rss/search?q=Kannada+actor+OR+actress+OR+cast+interview&hl=en-IN&gl=IN&ceid=IN:en',
    },
  ];
}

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

function stripHtml(s: string): string {
  return decodeXml(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml: string): Omit<NewsRssItem, 'feedId'>[] {
  const items: Omit<NewsRssItem, 'feedId'>[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = stripHtml(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const link = decodeXml(
      (block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
        block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ??
        '')
        .trim(),
    );
    const pubDate = decodeXml(block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '').trim();
    const description = stripHtml(block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '');
    const sourceName = stripHtml(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '') || null;
    const enclosure = block.match(/<enclosure[^>]+url="([^"]+)"/i)?.[1] ?? null;
    const media = block.match(/<media:content[^>]+url="([^"]+)"/i)?.[1] ?? null;
    if (!title || !link) continue;
    items.push({
      title,
      link,
      publishedAt: pubDate || null,
      sourceName,
      summary: description || null,
      imageUrl: enclosure || media || null,
    });
  }
  return items;
}

export function mentionsKannadaCinema(text: string): boolean {
  return /kannada|sandalwood|ಕನ್ನಡ|sandal\s*wood|ಕರ್ನಾಟಕ\s*ಚಿತ್ರ/i.test(text);
}

/** Drop non-cinema / off-topic noise. */
export function isKannadaCinemaNews(title: string, summary?: string | null): boolean {
  const blob = `${title} ${summary ?? ''}`;
  if (!mentionsKannadaCinema(blob)) {
    // Allow if clearly film industry + Kannada signal elsewhere is weak but cast words present
    if (!/(film|movie|cinema|actor|actress|trailer|release|shooting|ನಟ|ನಟಿ|ಚಿತ್ರ)/i.test(blob)) {
      return false;
    }
  }
  // Reject pure politics / cricket / stock unless cinema also mentioned strongly
  if (
    /\b(election|cricket|stock market|sensex|ipl)\b/i.test(blob) &&
    !/(film|movie|cinema|actor|actress|trailer)/i.test(blob)
  ) {
    return false;
  }
  return true;
}

export function classifyNewsCategory(title: string, summary?: string | null): NewsCategory {
  const t = `${title} ${summary ?? ''}`.toLowerCase();
  if (/ott|amazon prime|netflix|hotstar|zee5|aha|jio cinema/.test(t)) return 'OTT';
  if (/interview|opens up|speaks|exclusive chat/.test(t)) return 'INTERVIEWS';
  if (/cast|casting|joins|to play|heroine|hero opposite/.test(t)) return 'CASTING';
  if (/shooting|filming|on floors|cameras roll|ಶೂಟಿಂಗ್/.test(t)) return 'SHOOTING';
  if (/post production|pre production|production|wrap/.test(t)) return 'PRODUCTION';
  if (/theatre|theater|box office|collections|screens/.test(t)) return 'THEATRE';
  if (/trailer|teaser|release date|to release|ಬಿಡುಗಡೆ/.test(t)) return 'RELEASES';
  if (/award|function|event|felicit/.test(t)) return 'EVENTS';
  if (/industry|kfcc|cbfc|strike|association/.test(t)) return 'INDUSTRY';
  return 'LATEST';
}

export function extractEntitiesFromHeadline(title: string, summary?: string | null): {
  filmTitle: string | null;
  personName: string | null;
  /** All identifiable people from headline (+ summary fallback). */
  personNames: string[];
} {
  const blob = `${title}. ${summary ?? ''}`;
  const filmTitle =
    extractFilmTitleFromHeadline(title) ?? extractFilmTitleFromHeadline(blob);
  const fromTitle = extractPersonNamesFromHeadline(title);
  const personNames = fromTitle.length
    ? fromTitle
    : extractPersonNamesFromHeadline(blob);
  return {
    filmTitle,
    personName: personNames[0] ?? extractPersonNameFromHeadline(title) ?? null,
    personNames,
  };
}

export async function fetchNewsFeedSource(source: NewsFeedSource): Promise<{
  items: NewsRssItem[];
  error?: string;
}> {
  try {
    const res = await fetch(source.url, {
      headers: {
        'User-Agent': UA,
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) return { items: [], error: `${source.id} HTTP ${res.status}` };
    const xml = await res.text();
    const parsed = parseRssItems(xml).map((it) => ({ ...it, feedId: source.id }));
    return { items: parsed };
  } catch (e) {
    return { items: [], error: `${source.id}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Collect + fetch + extract Kannada cinema items (deduped by link). */
export async function collectKannadaNewsItems(opts?: {
  sources?: NewsFeedSource[];
  maxPerSource?: number;
}): Promise<{
  items: NewsRssItem[];
  sourcesChecked: number;
  errors: string[];
}> {
  const sources = opts?.sources ?? defaultNewsFeedSources();
  const maxPerSource = opts?.maxPerSource ?? 25;
  const errors: string[] = [];
  const byLink = new Map<string, NewsRssItem>();

  for (const source of sources) {
    const { items, error } = await fetchNewsFeedSource(source);
    if (error) errors.push(error);
    let kept = 0;
    for (const item of items) {
      if (kept >= maxPerSource) break;
      if (!isKannadaCinemaNews(item.title, item.summary)) continue;
      const key = item.link.split('&')[0] || item.link;
      if (!byLink.has(key)) {
        byLink.set(key, item);
        kept += 1;
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  return {
    items: [...byLink.values()],
    sourcesChecked: sources.length,
    errors,
  };
}

export function newsHeadlineKey(title: string): string {
  return normalizeText(title).slice(0, 160);
}

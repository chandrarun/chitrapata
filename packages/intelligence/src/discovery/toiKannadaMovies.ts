/**
 * Times of India — Latest Kannada Movies listing.
 * Titles + theatrical dates from the public listing page (evidence only).
 */

import type { PrismaClient } from '@prisma/client';
import type { DiscoveredFilm } from './tmdb.js';

export const TOI_KANNADA_MOVIES_URL =
  'https://timesofindia.indiatimes.com/entertainment/latest-new-movies/kannada-movies';

export const TOI_KANNADA_SOURCE_NAME = 'Times of India Kannada';

const UA =
  'ChitrapataCinemaIntelligence/0.1 (kannada-film-discovery; toi-listing; local-dev)';

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

/** Parse TOI listing dates like "23 Oct 2026" → YYYY-MM-DD. */
export function parseToiReleaseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = String(raw)
    .trim()
    .match(/^(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})\b/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MONTHS[m[2].toLowerCase()];
  const year = Number(m[3]);
  if (!month || !Number.isFinite(day) || day < 1 || day > 31) return null;
  return `${year}-${month}-${String(day).padStart(2, '0')}`;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function absoluteUrl(href: string): string {
  if (href.startsWith('http://') || href.startsWith('https://')) return href;
  if (href.startsWith('//')) return `https:${href}`;
  if (href.startsWith('/')) return `https://timesofindia.indiatimes.com${href}`;
  return `https://timesofindia.indiatimes.com/${href}`;
}

function languageFromCard(block: string): string | null {
  const smalls = [...block.matchAll(/<small>([^<]*)<\/small>/gi)].map((m) =>
    decodeEntities(m[1]).replace(/\s*\|\s*$/, '').trim(),
  );
  for (const s of smalls) {
    const token = s.split('|')[0]?.trim().toLowerCase();
    if (!token) continue;
    if (token === 'kannada') return 'kn';
    if (token === 'english') return 'en';
    if (token === 'hindi') return 'hi';
    if (token === 'tamil') return 'ta';
    if (token === 'telugu') return 'te';
    if (token === 'malayalam') return 'ml';
  }
  return null;
}

/**
 * Parse listing HTML into discovery candidates.
 * Keeps Kannada-language cards; drops other languages when labeled.
 */
export function parseToiKannadaMoviesHtml(html: string): DiscoveredFilm[] {
  const blocks = html.split(/<div class="mr_lft_box">/i).slice(1);
  const byKey = new Map<string, DiscoveredFilm>();

  for (const block of blocks) {
    const link = block.match(
      /href="((?:https?:)?\/\/timesofindia\.indiatimes\.com)?(\/entertainment\/kannada\/movie-details\/[^"]+)"/i,
    );
    const titleMatch = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    if (!titleMatch) continue;

    const title = decodeEntities(titleMatch[1].replace(/<[^>]+>/g, '')).trim();
    if (!title || title.length < 2) continue;

    const lang = languageFromCard(block);
    // Listing is Kannada-focused; skip clearly non-Kannada labels.
    if (lang && lang !== 'kn') continue;

    const dateMatch = block.match(
      /<h4[^>]*>\s*(\d{1,2}\s+[A-Za-z]+\s+20\d{2})(?:\s*\||\s*<|\s*$)/i,
    );
    const releaseDate = parseToiReleaseDate(dateMatch?.[1]);

    const img =
      block.match(/<img[^>]+(?:src|data-src)="([^"]+)"[^>]*(?:alt|title)="[^"]*"/i) ??
      block.match(/<img[^>]+(?:src|data-src)="([^"]+)"/i);
    const posterUrl = img?.[1] ? absoluteUrl(img[1]) : null;

    const path = link?.[2] ?? null;
    const discoveryUrl = path
      ? absoluteUrl(path)
      : TOI_KANNADA_MOVIES_URL;

    const key = `${title.toLowerCase()}|${releaseDate ?? ''}|${path ?? ''}`;
    if (byKey.has(key)) continue;

    byKey.set(key, {
      title,
      alternateTitles: [],
      releaseDate,
      originalLanguage: lang ?? 'kn',
      overview: null,
      posterUrl,
      backdropUrl: null,
      discoveryUrl,
      sourceName: TOI_KANNADA_SOURCE_NAME,
      sourceType: 'NEWS_PUBLICATION',
      discoverySnippet: `TOI Latest Kannada Movies listing${
        dateMatch?.[1] ? `; listed release ${dateMatch[1]}` : ''
      }`,
    });
  }

  return [...byKey.values()];
}

/** Ensure the TOI Kannada listing source row exists / has the listing URL. */
export async function ensureToiKannadaMoviesSource(prisma: PrismaClient) {
  const existing = await prisma.source.findFirst({
    where: { name: TOI_KANNADA_SOURCE_NAME },
  });
  if (existing) {
    if (existing.url !== TOI_KANNADA_MOVIES_URL || !existing.crawlAllowed) {
      return prisma.source.update({
        where: { id: existing.id },
        data: {
          url: TOI_KANNADA_MOVIES_URL,
          type: 'NEWS_PUBLICATION',
          active: true,
          enabled: true,
          crawlAllowed: true,
        },
      });
    }
    return existing;
  }
  return prisma.source.create({
    data: {
      name: TOI_KANNADA_SOURCE_NAME,
      url: TOI_KANNADA_MOVIES_URL,
      type: 'NEWS_PUBLICATION',
      priority: 3,
      reliability: 0.75,
      reliabilityScore: 0.75,
      official: false,
      verified: true,
      language: 'en',
      active: true,
      enabled: true,
      crawlAllowed: true,
    },
  });
}

export async function discoverFromToiKannadaMovies(): Promise<{
  sourcesChecked: number;
  candidates: DiscoveredFilm[];
  errors: string[];
}> {
  try {
    const res = await fetch(TOI_KANNADA_MOVIES_URL, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) {
      return {
        sourcesChecked: 1,
        candidates: [],
        errors: [`TOI listing fetch failed (${res.status})`],
      };
    }
    const html = await res.text();
    const candidates = parseToiKannadaMoviesHtml(html);
    if (candidates.length === 0) {
      return {
        sourcesChecked: 1,
        candidates: [],
        errors: ['TOI listing parsed zero movie cards — markup may have changed'],
      };
    }
    return { sourcesChecked: 1, candidates, errors: [] };
  } catch (e) {
    return {
      sourcesChecked: 1,
      candidates: [],
      errors: [e instanceof Error ? e.message : String(e)],
    };
  }
}

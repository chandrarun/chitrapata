/**
 * Live Kannada / Sandalwood film news from public RSS (Google News).
 * Mounted at GET /api/news/feed — must be registered before /:slug.
 * When a headline mentions a known movie, uses that film's poster as the thumbnail.
 */
import { Router } from 'express';
import {
  extractFilmTitleFromHeadline,
  matchMovieEntity,
  normalizeText,
  similarity,
} from '@chitrapata/intelligence';
import { prisma } from '../prisma.js';

export type RssNewsItem = {
  id: string;
  title: string;
  link: string;
  publishedAt: string | null;
  source: string | null;
  imageUrl: string | null;
  summary: string | null;
  movieSlug?: string | null;
};

type MoviePosterCandidate = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn: string | null;
  year: number | null;
  posterUrl: string | null;
  tmdbId: number | null;
  imdbId: string | null;
};

/** Single-token titles that are too generic to match from headlines alone. */
const GENERIC_TITLE_BLOCKLIST = new Set(
  [
    'actor',
    'actress',
    'film',
    'movie',
    'cinema',
    'love',
    'home',
    'man',
    'woman',
    'boy',
    'girl',
    'day',
    'days',
    'time',
    'life',
    'king',
    'queen',
    'war',
    'star',
    'hero',
    'story',
    'family',
    'india',
    'kannada',
    'sandalwood',
    'review',
    'trailer',
    'release',
    'award',
    'awards',
    'official',
    'video',
    'videos',
  ].map((s) => normalizeText(s)),
);

const MIN_MATCH_SCORE = 0.9;

const FEEDS: { id: string; label: string; url: string }[] = [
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
    label: 'Google News',
    url: 'https://news.google.com/rss/search?q=Kannada+film+trailer+OR+release+OR+shooting&hl=en-IN&gl=IN&ceid=IN:en',
  },
];

const UA = 'ChitrapataNewsFeed/1.0 (Kannada cinema directory; local-dev)';
const CACHE_MS = 10 * 60 * 1000;

let cache: { at: number; items: RssNewsItem[] } | null = null;
let movieCache: { at: number; movies: MoviePosterCandidate[] } | null = null;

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

function extractImage(block: string, description: string): string | null {
  const media =
    block.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ??
    block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] ??
    block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i)?.[1];
  if (media) return decodeXml(media);

  const imgInDesc = description.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
  if (imgInDesc) return decodeXml(imgInDesc);

  return null;
}

function parseItems(xml: string, feedLabel: string): RssNewsItem[] {
  const items: RssNewsItem[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = decodeXml((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim());
    const link = decodeXml(
      (
        block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ??
        block.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ??
        ''
      ).trim(),
    );
    const pubDate = decodeXml((block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '').trim());
    const descriptionRaw = (block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '').trim();
    const source =
      decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '').trim()) || feedLabel;
    const guid = decodeXml((block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i)?.[1] ?? '').trim());
    if (!title || !link) continue;

    const published = pubDate ? new Date(pubDate) : null;
    items.push({
      id: guid || link,
      title:
        title
          .replace(/\s*-\s*[^-]+$/, (m) => {
            return m.length < 40 ? '' : m;
          })
          .trim() || title,
      link,
      publishedAt: published && !Number.isNaN(published.getTime()) ? published.toISOString() : null,
      source,
      imageUrl: extractImage(block, descriptionRaw),
      summary: stripHtml(descriptionRaw).slice(0, 280) || null,
    });
  }
  return items;
}

async function fetchFeed(feed: (typeof FEEDS)[0]): Promise<RssNewsItem[]> {
  const res = await fetch(feed.url, {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    console.warn(`[news/feed] ${feed.id} failed: ${res.status}`);
    return [];
  }
  const xml = await res.text();
  return parseItems(xml, feed.label);
}

function dedupe(items: RssNewsItem[]): RssNewsItem[] {
  const seen = new Set<string>();
  const out: RssNewsItem[] = [];
  for (const it of items) {
    const key = it.title.toLowerCase().replace(/[^\w\u0C80-\u0CFF]+/g, '').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

async function loadMoviesWithPosters(): Promise<MoviePosterCandidate[]> {
  if (movieCache && Date.now() - movieCache.at < CACHE_MS) {
    return movieCache.movies;
  }

  const rows = await prisma.movie.findMany({
    where: {
      industry: 'KANNADA_CINEMA',
      OR: [{ posterUrl: { not: null } }, { posters: { some: {} } }],
    },
    select: {
      id: true,
      slug: true,
      titleEn: true,
      titleKn: true,
      year: true,
      posterUrl: true,
      tmdbId: true,
      imdbId: true,
      posters: {
        select: { url: true, isPrimary: true, sortOrder: true },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        take: 1,
      },
    },
  });

  const movies: MoviePosterCandidate[] = rows
    .map((m) => ({
      id: m.id,
      slug: m.slug,
      titleEn: m.titleEn,
      titleKn: m.titleKn,
      year: m.year,
      posterUrl: m.posters[0]?.url ?? m.posterUrl,
      tmdbId: m.tmdbId,
      imdbId: m.imdbId,
    }))
    .filter((m) => Boolean(m.posterUrl));

  movies.sort((a, b) => b.titleEn.length - a.titleEn.length);
  movieCache = { at: Date.now(), movies };
  return movies;
}

/** "Toxic: A Fairy Tale…" → also "Toxic" for headline quotes. */
function titleAliases(title: string): string[] {
  const out = [title];
  const beforeColon = title.split(':')[0]?.trim();
  if (beforeColon && beforeColon.length >= 3 && normalizeText(beforeColon) !== normalizeText(title)) {
    out.push(beforeColon);
  }
  const beforeDash = title.split(/\s+[–—-]\s+/)[0]?.trim();
  if (beforeDash && beforeDash.length >= 3 && normalizeText(beforeDash) !== normalizeText(title)) {
    out.push(beforeDash);
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whole-phrase / whole-token match — never match "veera" inside "veeragase". */
function phraseInText(haystack: string, phrase: string): boolean {
  const hay = normalizeText(haystack);
  const needle = normalizeText(phrase);
  if (!hay || !needle || needle.length < 3) return false;
  const tokens = needle.split(/\s+/).filter(Boolean);
  // Strip possessives so "Toxic's" / "Toxic’s" still match "Toxic"
  const hayTokens = hay.split(/\s+/).map((t) => t.replace(/['’]s$/i, ''));
  if (tokens.length === 1) {
    const n = tokens[0]!;
    return hayTokens.some((t) => t === n);
  }
  const n = tokens.length;
  for (let i = 0; i <= hayTokens.length - n; i++) {
    if (tokens.every((t, j) => hayTokens[i + j] === t)) return true;
  }
  return false;
}

function isUsableTitleCandidate(raw: string): boolean {
  const t = raw.trim();
  if (t.length < 3 || t.length > 80) return false;
  const n = normalizeText(t);
  if (!n || GENERIC_TITLE_BLOCKLIST.has(n)) return false;
  if (/^\d+$/.test(n)) return false;
  // Too-generic single short tokens (quoted/possessive extractors may still push 3–4 letter titles)
  if (!n.includes(' ') && n.length < 4) return false;
  return true;
}

/**
 * Pull likely film titles from the full RSS item (title + summary).
 * Multiple patterns — later scoring decides the winner.
 */
function extractTitleCandidates(item: RssNewsItem): string[] {
  const title = item.title;
  const summary = item.summary ?? '';
  const found: string[] = [];

  const push = (v: string | null | undefined) => {
    if (!v) return;
    const cleaned = v
      .replace(/\s+/g, ' ')
      .replace(/^(?:kannada\s+)?(?:film|movie)\s+/i, '')
      .replace(/\s+(?:kannada\s+)?(?:film|movie|review|trailer)$/i, '')
      .trim();
    if (isUsableTitleCandidate(cleaned)) found.push(cleaned);
  };

  // 1) Quoted titles
  for (const m of title.matchAll(/['"“”‘’«»]([^'"“”‘’«»]{2,80})['"“”‘’«»]/g)) {
    push(m[1]);
  }

  // 1b) Possessive film titles: Toxic's / Kantara's
  for (const m of title.matchAll(/\b([A-Za-z\u0C80-\u0CFF][\w\u0C80-\u0CFF]{2,40})['’]s\b/g)) {
    push(m[1]);
  }

  // 2) Review / Trailer patterns: "Review—Title" / "Review: Title" / "Title - Official Trailer"
  const review = title.match(
    /(?:kannada\s+)?(?:movie\s+)?review\s*[^A-Za-z\u0C80-\u0CFF0-9]{1,3}\s*([A-Za-z\u0C80-\u0CFF0-9][^—–\-:|]{1,60}?)(?:\s*[—–\-:]|\s*$)/i,
  );
  if (review?.[1]) push(review[1]);

  // Also split on common garbled separators (???) between Review and title
  const reviewGarbled = title.match(
    /(?:kannada\s+)?(?:movie\s+)?review\?+\s*([^?:—–\-|]{2,60}?)(?:\s*[:?—–\-|]|\s*$)/i,
  );
  if (reviewGarbled?.[1]) push(reviewGarbled[1]);

  const trailer = title.match(/^(.{2,60}?)\s*[-–—:|]\s*(?:official\s+)?trailer\b/i);
  if (trailer?.[1]) push(trailer[1]);

  // 3) Intelligence headline extractor
  push(extractFilmTitleFromHeadline(title));
  if (summary) push(extractFilmTitleFromHeadline(summary));

  // 5) Leading title before OTT / box-office / release keywords
  const lead = title.match(
    /^['"“”‘’]?([A-Za-z\u0C80-\u0CFF][\w\u0C80-\u0CFF'’]{1,40})['"“”‘’]?\s+(?:ott|box[\s-]*office|release|trailer|review)\b/i,
  );
  if (lead?.[1]) push(lead[1]);

  // Dedupe preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of found) {
    const key = normalizeText(c);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

type ScoredMatch = {
  movie: MoviePosterCandidate;
  score: number;
  method: string;
  candidate: string;
};

function scoreMovieAgainstCandidate(
  candidate: string,
  movie: MoviePosterCandidate,
  headline: string,
): number {
  const nCand = normalizeText(candidate);
  const titles = [
    ...titleAliases(movie.titleEn),
    ...(movie.titleKn ? titleAliases(movie.titleKn) : []),
  ];
  let best = 0;
  for (const t of titles) {
    const nTitle = normalizeText(t);
    if (!nTitle) continue;
    if (GENERIC_TITLE_BLOCKLIST.has(nTitle) && !nTitle.includes(' ')) continue;

    // Exact / near-exact (including pre-colon alias)
    if (nCand === nTitle) {
      best = Math.max(best, 1);
      continue;
    }

    let s = similarity(candidate, t);

    // Prefix false friends: "chandra" vs "chandrahasa"
    if (nTitle.startsWith(nCand) && nTitle.length > nCand.length + 2 && !nCand.includes(' ')) {
      // Allow if full title continues with separator words already stripped via alias;
      // only penalize when candidate is a strict prefix of a single fused token
      if (!nTitle.includes(' ') || nTitle.replace(nCand, '').replace(/^\s+/, '').length > 0) {
        const rest = nTitle.slice(nCand.length);
        if (rest && !/^[\s:]/.test(rest) && !nCand.includes(' ')) s *= 0.4;
      }
    }
    if (nCand.startsWith(nTitle) && nCand.length > nTitle.length + 2 && !nTitle.includes(' ')) {
      s *= 0.4;
    }

    const ratio = Math.min(nCand.length, nTitle.length) / Math.max(nCand.length, nTitle.length);
    if (ratio < 0.65 && nCand !== nTitle) s *= 0.5;

    best = Math.max(best, s);
  }

  const yearHit = headline.match(/\b((?:19|20)\d{2})\b/);
  if (yearHit && movie.year) {
    if (Number(yearHit[1]) === movie.year) best = Math.min(1, best + 0.04);
    else if (Math.abs(Number(yearHit[1]) - movie.year) > 2) best *= 0.85;
  }

  const appears =
    phraseInText(headline, movie.titleEn) ||
    titleAliases(movie.titleEn).some((a) => phraseInText(headline, a)) ||
    (movie.titleKn ? titleAliases(movie.titleKn).some((a) => phraseInText(headline, a)) : false) ||
    phraseInText(headline, candidate);
  if (!appears && best < 0.98) best *= 0.55;

  return best;
}

// Local helpers above; similarity imported from @chitrapata/intelligence

function resolveMovieForItem(
  item: RssNewsItem,
  movies: MoviePosterCandidate[],
  byNormalizedTitle: Map<string, MoviePosterCandidate>,
): ScoredMatch | null {
  const headline = item.title;
  const blob = `${item.title}\n${item.summary ?? ''}`;
  const candidates = extractTitleCandidates(item);
  const scored: ScoredMatch[] = [];
  const entityIndex = movies.map((m) => ({
    id: m.id,
    title: m.titleEn,
    alternateTitles: [
      ...titleAliases(m.titleEn).slice(1),
      ...(m.titleKn ? titleAliases(m.titleKn) : []),
    ],
    tmdbId: m.tmdbId,
    imdbId: m.imdbId,
  }));

  // Path A: extracted candidates → exact/alias map + entity resolution
  for (const candidate of candidates) {
    const exact = byNormalizedTitle.get(normalizeText(candidate));
    if (exact) {
      const score = scoreMovieAgainstCandidate(candidate, exact, headline);
      scored.push({ movie: exact, score: Math.max(score, 0.99), method: 'exact-title', candidate });
      continue;
    }

    const entity = matchMovieEntity({ title: candidate }, entityIndex);
    if (entity.matchedId && !entity.requiresHumanReview && entity.confidence >= 0.85) {
      const movie = movies.find((m) => m.id === entity.matchedId);
      if (movie) {
        const score = scoreMovieAgainstCandidate(candidate, movie, headline);
        if (score >= MIN_MATCH_SCORE) {
          scored.push({
            movie,
            score: Math.max(score, entity.confidence),
            method: `extract:${entity.method}`,
            candidate,
          });
        }
      }
    }
  }

  // Path B: catalogue title OR pre-colon alias as whole phrase (quoted/possessive shorts allowed)
  const hayNorm = normalizeText(blob);
  const hayTokens = new Set(
    hayNorm
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => t.replace(/['’]s$/i, '')),
  );
  for (const movie of movies) {
    const aliases = [
      ...titleAliases(movie.titleEn),
      ...(movie.titleKn ? titleAliases(movie.titleKn) : []),
    ];
    for (const t of aliases) {
      const n = normalizeText(t);
      if (!n || GENERIC_TITLE_BLOCKLIST.has(n)) continue;
      const quotedInHeadline = new RegExp(
        `['"“”‘’]\\s*${escapeRegExp(t)}\\s*['"“”‘’]`,
        'i',
      ).test(headline);
      const possessiveInHeadline = new RegExp(`\\b${escapeRegExp(t)}['’]s\\b`, 'i').test(
        headline,
      );
      const filmCue = new RegExp(
        `\\b${escapeRegExp(t)}(?:['’]s)?\\b(?:\\s+[\\w''""“”‘’-]{0,20}){0,3}\\s+\\b(?:ott|box[\\s-]*office|release|trailer|review|film|movie)\\b|\\b(?:ott|box[\\s-]*office|release|trailer|review|reacts\\s+to|worth\\s+the\\s+hype)\\b(?:\\s+[\\w''""“”‘’-]{0,20}){0,4}\\s+['"“”‘’]?${escapeRegExp(t)}\\b`,
        'i',
      ).test(headline);

      // Short single-token titles need a strong signal (quote, possessive, or nearby film cue)
      if (!n.includes(' ') && n.length <= 8 && !quotedInHeadline && !possessiveInHeadline && !filmCue) {
        continue;
      }
      const first = n.split(/\s+/)[0]!;
      if (!hayTokens.has(first)) continue;
      if (!phraseInText(headline, t) && !phraseInText(blob, t)) continue;
      let score = scoreMovieAgainstCandidate(t, movie, headline);
      if (quotedInHeadline || possessiveInHeadline) {
        score = Math.min(1, Math.max(score, 0.95) + 0.03);
      } else if (filmCue) {
        score = Math.min(1, Math.max(score, 0.92));
      } else if (!n.includes(' ') && n.length <= 8) {
        score *= 0.85;
      }
      if (score >= MIN_MATCH_SCORE) {
        scored.push({ movie, score, method: 'phrase-in-headline', candidate: t });
      }
    }
  }

  if (!scored.length) return null;

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0]!;
  if (top.score < MIN_MATCH_SCORE) return null;

  const runner = scored.find((s) => s.movie.id !== top.movie.id);
  if (runner && top.score - runner.score < 0.04 && runner.score >= MIN_MATCH_SCORE - 0.02) {
    const strong = (s: ScoredMatch) =>
      s.score >= 0.99 || s.method === 'exact-title' || s.method.startsWith('extract:');
    // Keep a decisive exact/extract hit over a near-tied bare phrase (e.g. Toxic vs Kiccha)
    if (!(strong(top) && !strong(runner))) {
      return null;
    }
  }

  const finalOk =
    top.score >= 0.99 ||
    phraseInText(headline, top.movie.titleEn) ||
    titleAliases(top.movie.titleEn).some((a) => phraseInText(headline, a)) ||
    (top.movie.titleKn
      ? titleAliases(top.movie.titleKn).some((a) => phraseInText(headline, a))
      : false) ||
    phraseInText(headline, top.candidate);
  if (!finalOk) return null;

  // Drop quoted asides in award/person profiles (keep box-office / film stories)
  if (
    /\b(award|phalke|who is)\b/i.test(headline) &&
    !/\b(review|trailer|ott|release|box[\s-]*office|worth the hype|shooting|filming)\b/i.test(
      headline,
    )
  ) {
    const primary = candidates[0];
    if (!primary || normalizeText(primary) !== normalizeText(top.candidate)) {
      return null;
    }
  }

  return top;
}

async function enrichWithMoviePosters(items: RssNewsItem[]): Promise<RssNewsItem[]> {
  let movies: MoviePosterCandidate[] = [];
  try {
    movies = await loadMoviesWithPosters();
  } catch (err) {
    console.warn(
      '[news/feed] movie poster enrichment skipped:',
      err instanceof Error ? err.message : err,
    );
    return items;
  }
  if (!movies.length) return items;

  const byNormalizedTitle = new Map<string, MoviePosterCandidate>();
  for (const m of movies) {
    for (const alias of titleAliases(m.titleEn)) {
      byNormalizedTitle.set(normalizeText(alias), m);
    }
    if (m.titleKn) {
      for (const alias of titleAliases(m.titleKn)) {
        byNormalizedTitle.set(normalizeText(alias), m);
      }
    }
  }

  return items.map((item) => {
    const rssImage = item.imageUrl;
    const match = resolveMovieForItem(item, movies, byNormalizedTitle);
    if (!match?.movie.posterUrl) {
      return { ...item, imageUrl: rssImage, movieSlug: null };
    }
    return {
      ...item,
      imageUrl: match.movie.posterUrl,
      movieSlug: match.movie.slug,
    };
  });
}

export async function getLiveFilmNews(limit = 20): Promise<RssNewsItem[]> {
  // Bust in-memory cache when enrichment logic reloads in dev
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return cache.items.slice(0, limit);
  }

  const batches = await Promise.all(FEEDS.map((f) => fetchFeed(f).catch(() => [] as RssNewsItem[])));
  const merged = dedupe(batches.flat()).sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  const enriched = await enrichWithMoviePosters(merged);
  cache = { at: Date.now(), items: enriched };
  return enriched.slice(0, limit);
}

/** Dev/test helper — force refresh on next request. */
export function clearNewsFeedCache() {
  cache = null;
  movieCache = null;
}

export function createNewsFeedHandlers(router: Router) {
  router.get('/feed', async (req, res, next) => {
    try {
      if (req.query.refresh === '1' || req.query.refresh === 'true') {
        clearNewsFeedCache();
      }
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 12) || 12));
      const liveOnly = req.query.live === '1' || req.query.live === 'true';

      // Prefer News Agent–persisted articles when available (pipeline end state)
      if (!liveOnly) {
        const curated = await prisma.newsArticle.findMany({
          where: { isDemo: false },
          orderBy: { publishedAt: 'desc' },
          take: limit,
          include: { source: true, movie: { select: { slug: true, posterUrl: true } } },
        });
        if (curated.length > 0) {
          const data: RssNewsItem[] = curated.map((a) => ({
            id: a.id,
            title: a.headlineEn,
            link: `/news/${a.slug}`,
            publishedAt: a.publishedAt.toISOString(),
            source: a.source?.name ?? 'Chitrapata',
            imageUrl: a.imageUrl ?? a.movie?.posterUrl ?? null,
            summary: a.summaryEn,
            movieSlug: a.movie?.slug ?? null,
          }));
          res.setHeader('Cache-Control', 'no-store');
          res.json({
            data,
            meta: {
              source: 'news_agent',
              cachedAt: null,
              count: data.length,
              matchedPosters: data.filter((d) => d.movieSlug).length,
            },
          });
          return;
        }
      }

      const data = await getLiveFilmNews(limit);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        data,
        meta: {
          source: 'google_news_rss',
          cachedAt: cache?.at ? new Date(cache.at).toISOString() : null,
          count: data.length,
          matchedPosters: data.filter((d) => d.movieSlug).length,
        },
      });
    } catch (err) {
      next(err);
    }
  });
}


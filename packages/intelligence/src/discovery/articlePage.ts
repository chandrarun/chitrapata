/**
 * Lightweight article-page fetch for catalogue title evidence.
 * Uses native fetch only (no browser). Timeouts, size caps, redirects followed by fetch.
 * Does not bypass paywalls or access controls.
 */

export type ArticlePageEvidence = {
  url: string;
  canonicalUrl: string | null;
  pageTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  jsonLdMovieNames: string[];
  jsonLdHeadline: string | null;
  textExcerpt: string | null;
  publishedHint: string | null;
  fetchStatus: 'ok' | 'unavailable' | 'timeout' | 'too_large' | 'error';
  errorMessage?: string;
};

const UA = 'ChitrapataCinemaIntelligence/0.1 (+catalogue enrichment; respectful fetch)';
const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_BYTES = 512_000;

function metaContent(html: string, key: string): string | null {
  const prop = new RegExp(
    `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
    'i',
  );
  const prop2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
    'i',
  );
  return html.match(prop)?.[1]?.trim() || html.match(prop2)?.[1]?.trim() || null;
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

function extractJsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const parsed = JSON.parse(m[1]!.trim());
      if (Array.isArray(parsed)) blocks.push(...parsed);
      else blocks.push(parsed);
    } catch {
      /* ignore malformed JSON-LD */
    }
  }
  return blocks;
}

function walkJsonLd(
  node: unknown,
  out: { movieNames: string[]; headline: string | null },
): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const n of node) walkJsonLd(n, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const type = String(obj['@type'] ?? '');
  if (/Movie|TVSeries|MovieSeries/i.test(type) && typeof obj.name === 'string') {
    out.movieNames.push(obj.name.trim());
  }
  if (/NewsArticle|Article|BlogPosting/i.test(type)) {
    if (typeof obj.headline === 'string' && !out.headline) out.headline = obj.headline.trim();
    if (obj.about) walkJsonLd(obj.about, out);
  }
  if (obj['@graph']) walkJsonLd(obj['@graph'], out);
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetch and parse a publisher page for title/meta evidence.
 * Returns fetchStatus !== ok on failure (caller must not invent movie data).
 */
export async function fetchArticlePageEvidence(
  url: string,
  opts?: { timeoutMs?: number },
): Promise<ArticlePageEvidence> {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const empty = (status: ArticlePageEvidence['fetchStatus'], errorMessage?: string): ArticlePageEvidence => ({
    url,
    canonicalUrl: null,
    pageTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    jsonLdMovieNames: [],
    jsonLdHeadline: null,
    textExcerpt: null,
    publishedHint: null,
    fetchStatus: status,
    errorMessage,
  });

  if (!url || !/^https?:\/\//i.test(url) || url.startsWith('backfill://')) {
    return empty('unavailable', 'non-http url');
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: ac.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    });
    if (!res.ok) return empty('unavailable', `HTTP ${res.status}`);

    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return empty('too_large', `body ${buf.byteLength} bytes`);

    const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const canonical =
      html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i)?.[1] ||
      null;

    const jsonOut = { movieNames: [] as string[], headline: null as string | null };
    for (const block of extractJsonLdBlocks(html)) walkJsonLd(block, jsonOut);

    const text = stripTags(html).slice(0, 2_500);

    return {
      url: res.url || url,
      canonicalUrl: canonical ? decodeEntities(canonical) : null,
      pageTitle: titleTag ? decodeEntities(titleTag) : null,
      metaDescription: metaContent(html, 'description'),
      ogTitle: metaContent(html, 'og:title'),
      ogDescription: metaContent(html, 'og:description'),
      jsonLdMovieNames: [...new Set(jsonOut.movieNames.filter(Boolean))],
      jsonLdHeadline: jsonOut.headline,
      textExcerpt: text || null,
      publishedHint:
        metaContent(html, 'article:published_time') ||
        metaContent(html, 'publish-date') ||
        null,
      fetchStatus: 'ok',
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/abort/i.test(msg)) return empty('timeout', msg);
    return empty('error', msg.slice(0, 200));
  } finally {
    clearTimeout(timer);
  }
}

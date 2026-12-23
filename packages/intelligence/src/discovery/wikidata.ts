/**
 * Wikidata SPARQL — open evidence provider for film release dates.
 * Properties: P4947 TMDB movie ID, P345 IMDb ID, P577 publication date.
 * No API key. Respect https://www.wikidata.org/wiki/Wikidata:Data_access
 */

export type WikidataFilmClaim = {
  wikidataId: string;
  label: string;
  tmdbId?: number;
  imdbId?: string;
  releaseDate?: string; // YYYY-MM-DD
};

const SPARQL = 'https://query.wikidata.org/sparql';
const UA = 'ChitrapataCinemaIntelligence/0.1 (kannada-film-website; release-date validation)';

function ymd(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return m?.[1];
}

async function sparqlJson(query: string): Promise<{
  results: { bindings: Record<string, { value: string }>[] };
}> {
  const url = new URL(SPARQL);
  url.searchParams.set('format', 'json');
  url.searchParams.set('query', query);
  const res = await fetch(url, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
  });
  if (!res.ok) {
    throw new Error(`Wikidata SPARQL failed (${res.status})`);
  }
  return res.json() as Promise<{
    results: { bindings: Record<string, { value: string }>[] };
  }>;
}

function parseBindings(
  bindings: Record<string, { value: string }>[],
): WikidataFilmClaim[] {
  const out: WikidataFilmClaim[] = [];
  for (const b of bindings) {
    const uri = b.item?.value ?? '';
    const id = uri.split('/').pop();
    if (!id) continue;
    out.push({
      wikidataId: id,
      label: b.itemLabel?.value ?? id,
      tmdbId: b.tmdb?.value ? Number(b.tmdb.value) : undefined,
      imdbId: b.imdb?.value,
      releaseDate: ymd(b.date?.value),
    });
  }
  return out;
}

/** Batch lookup by TMDB movie IDs (P4947). Chunks of 40. */
export async function lookupWikidataByTmdbIds(
  tmdbIds: number[],
): Promise<Map<number, WikidataFilmClaim>> {
  const map = new Map<number, WikidataFilmClaim>();
  const unique = [...new Set(tmdbIds.filter((n) => Number.isFinite(n)))];
  for (let i = 0; i < unique.length; i += 40) {
    const chunk = unique.slice(i, i + 40);
    const values = chunk.map((id) => `"${id}"`).join(' ');
    const query = `
SELECT ?item ?itemLabel ?tmdb ?imdb ?date WHERE {
  VALUES ?tmdb { ${values} }
  ?item wdt:P4947 ?tmdb.
  OPTIONAL { ?item wdt:P345 ?imdb. }
  OPTIONAL { ?item wdt:P577 ?date. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,kn". }
}`;
    try {
      const json = await sparqlJson(query);
      for (const claim of parseBindings(json.results.bindings)) {
        if (claim.tmdbId != null) map.set(claim.tmdbId, claim);
      }
    } catch (e) {
      console.warn('Wikidata chunk failed:', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return map;
}

/** Lookup by IMDb IDs (P345). */
export async function lookupWikidataByImdbIds(
  imdbIds: string[],
): Promise<Map<string, WikidataFilmClaim>> {
  const map = new Map<string, WikidataFilmClaim>();
  const unique = [...new Set(imdbIds.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 40) {
    const chunk = unique.slice(i, i + 40);
    const values = chunk.map((id) => `"${id}"`).join(' ');
    const query = `
SELECT ?item ?itemLabel ?tmdb ?imdb ?date WHERE {
  VALUES ?imdb { ${values} }
  ?item wdt:P345 ?imdb.
  OPTIONAL { ?item wdt:P4947 ?tmdb. }
  OPTIONAL { ?item wdt:P577 ?date. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,kn". }
}`;
    try {
      const json = await sparqlJson(query);
      for (const claim of parseBindings(json.results.bindings)) {
        if (claim.imdbId) map.set(claim.imdbId, claim);
      }
    } catch (e) {
      console.warn('Wikidata IMDb chunk failed:', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return map;
}

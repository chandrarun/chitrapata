/**
 * Open-source Kannada film directory by year.
 * Sources: Wikidata (SPARQL), Wikipedia (MediaWiki API), TMDB (verify / enrich).
 * Chitrapata owns canonical dates — imports write provisional releaseDate + Evidence only.
 */

export type DirectoryFilm = {
  title: string;
  titleKn?: string | null;
  releaseDate?: string | null; // YYYY-MM-DD
  year: number;
  month?: number | null;
  wikidataId?: string | null;
  wikipediaTitle?: string | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  sources: string[]; // e.g. Wikidata, Wikipedia, TMDB
};

const SPARQL = 'https://query.wikidata.org/sparql';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const UA =
  'ChitrapataCinemaIntelligence/0.1 (kannada-film-directory; contact: local-dev)';

function ymd(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4}-\d{2}-\d{2})/);
  return m?.[1] ?? null;
}

async function sparqlJson(query: string) {
  const url = new URL(SPARQL);
  url.searchParams.set('format', 'json');
  url.searchParams.set('query', query);
  const res = await fetch(url, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
  });
  if (!res.ok) throw new Error(`Wikidata SPARQL failed (${res.status})`);
  return res.json() as Promise<{
    results: { bindings: Record<string, { value: string }>[] };
  }>;
}

/** Kannada-language films with P577 in the given calendar year. */
export async function discoverKannadaFilmsFromWikidata(
  year: number,
): Promise<DirectoryFilm[]> {
  const query = `
SELECT ?item ?itemLabel ?itemLabelKn ?date ?tmdb ?imdb WHERE {
  ?item wdt:P31/wdt:P279* wd:Q11424.
  { ?item wdt:P364 wd:Q33673. } UNION { ?item wdt:P407 wd:Q33673. }
  ?item wdt:P577 ?date.
  FILTER (YEAR(?date) = ${year})
  OPTIONAL { ?item wdt:P4947 ?tmdb. }
  OPTIONAL { ?item wdt:P345 ?imdb. }
  OPTIONAL {
    ?item rdfs:label ?itemLabelKn.
    FILTER (LANG(?itemLabelKn) = "kn")
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY ?date ?itemLabel`;

  const json = await sparqlJson(query);
  const byId = new Map<string, DirectoryFilm>();

  for (const b of json.results.bindings) {
    const id = (b.item?.value ?? '').split('/').pop();
    if (!id) continue;
    const date = ymd(b.date?.value);
    const title = b.itemLabel?.value?.trim();
    if (!title || /^Q\d+$/.test(title)) continue;
    const existing = byId.get(id);
    const month = date ? Number(date.slice(5, 7)) : null;
    if (!existing) {
      byId.set(id, {
        title,
        titleKn: b.itemLabelKn?.value ?? null,
        releaseDate: date,
        year,
        month,
        wikidataId: id,
        tmdbId: b.tmdb?.value ? Number(b.tmdb.value) : null,
        imdbId: b.imdb?.value ?? null,
        sources: ['Wikidata'],
      });
    } else if (date && (!existing.releaseDate || date < existing.releaseDate)) {
      existing.releaseDate = date;
      existing.month = month;
    }
  }
  return [...byId.values()];
}

/**
 * Titles from Wikipedia category + list page (MediaWiki API — not HTML scrape).
 * Uses Category:{year}_Kannada-language_films only (avoids actor/meta wikilinks from list pages).
 */
export async function discoverKannadaFilmsFromWikipedia(
  year: number,
): Promise<DirectoryFilm[]> {
  const titles = new Set<string>();
  const catTitles = [
    `Category:${year}_Kannada-language_films`,
    `Category:Kannada-language_films_of_${year}`,
  ];

  for (const cmtitle of catTitles) {
    const catUrl = new URL(WIKI_API);
    catUrl.searchParams.set('action', 'query');
    catUrl.searchParams.set('list', 'categorymembers');
    catUrl.searchParams.set('cmtitle', cmtitle);
    catUrl.searchParams.set('cmlimit', '500');
    catUrl.searchParams.set('cmtype', 'page');
    catUrl.searchParams.set('format', 'json');
    try {
      const catRes = await fetch(catUrl, { headers: { 'User-Agent': UA } });
      if (!catRes.ok) continue;
      const catJson = (await catRes.json()) as {
        query?: { categorymembers?: { title: string }[] };
      };
      for (const row of catJson.query?.categorymembers ?? []) {
        const title = cleanWikiFilmTitle(row.title);
        if (title) titles.add(title);
      }
    } catch {
      /* optional */
    }
  }

  // Fallback: parse list page but only italic film links ''[[Title]]'' common in film tables
  if (titles.size === 0) {
    const page = `List_of_Kannada_films_of_${year}`;
    const url = new URL(WIKI_API);
    url.searchParams.set('action', 'parse');
    url.searchParams.set('page', page);
    url.searchParams.set('prop', 'wikitext');
    url.searchParams.set('format', 'json');
    url.searchParams.set('redirects', '1');
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.ok) {
        const json = (await res.json()) as {
          error?: { code: string };
          parse?: { wikitext: { '*': string } };
        };
        if (!json.error) {
          const wikitext = json.parse?.wikitext?.['*'] ?? '';
          const italicLink = /''\s*\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]\s*''/g;
          let m: RegExpExecArray | null;
          while ((m = italicLink.exec(wikitext))) {
            const title = cleanWikiFilmTitle(m[1]!);
            if (title) titles.add(title);
          }
        }
      }
    } catch {
      /* optional */
    }
  }

  return [...titles].map((title) => ({
    title,
    year,
    month: null,
    wikipediaTitle: title,
    sources: ['Wikipedia'],
  }));
}

function cleanWikiFilmTitle(raw: string): string | null {
  let t = raw.trim().replace(/_/g, ' ');
  if (!t) return null;
  if (/^(File|Image|Category|Template|Wikipedia|Help|Portal|List of|WP:)/i.test(t)) return null;
  if (/\((actor|actress|director|producer|singer|composer|cinematographer|writer)\)/i.test(t))
    return null;
  if (/films? of \d{4}/i.test(t)) return null;
  if (/^(box office|gross revenue|Kannada language|Karnataka|The Hindu|News18)/i.test(t))
    return null;
  t = t.replace(/\s*\(\d{4} film\)\s*$/i, '').replace(/\s*\(film\)\s*$/i, '').trim();
  if (t.length < 2 || t.length > 80) return null;
  return t;
}

export function mergeDirectoryFilms(groups: DirectoryFilm[][]): DirectoryFilm[] {
  const key = (t: string) =>
    t
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const map = new Map<string, DirectoryFilm>();
  for (const group of groups) {
    for (const film of group) {
      const k = key(film.title);
      if (!k) continue;
      const prev = map.get(k);
      if (!prev) {
        map.set(k, { ...film, sources: [...film.sources] });
        continue;
      }
      const sources = new Set([...prev.sources, ...film.sources]);
      map.set(k, {
        title: prev.title.length >= film.title.length ? prev.title : film.title,
        titleKn: prev.titleKn || film.titleKn,
        releaseDate: prev.releaseDate || film.releaseDate,
        year: prev.year,
        month: prev.month ?? film.month,
        wikidataId: prev.wikidataId || film.wikidataId,
        wikipediaTitle: prev.wikipediaTitle || film.wikipediaTitle,
        tmdbId: prev.tmdbId || film.tmdbId,
        imdbId: prev.imdbId || film.imdbId,
        sources: [...sources],
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    const da = a.releaseDate ?? `${a.year}-99-99`;
    const db = b.releaseDate ?? `${b.year}-99-99`;
    return da.localeCompare(db) || a.title.localeCompare(b.title);
  });
}

/** Build directory for one year from Wikidata + Wikipedia (caller may add TMDB). */
export async function buildOpenYearDirectory(year: number): Promise<{
  year: number;
  films: DirectoryFilm[];
  errors: string[];
}> {
  const errors: string[] = [];
  let wd: DirectoryFilm[] = [];
  let wiki: DirectoryFilm[] = [];

  try {
    wd = await discoverKannadaFilmsFromWikidata(year);
  } catch (e) {
    errors.push(`Wikidata: ${e instanceof Error ? e.message : String(e)}`);
  }

  try {
    wiki = await discoverKannadaFilmsFromWikipedia(year);
  } catch (e) {
    errors.push(`Wikipedia: ${e instanceof Error ? e.message : String(e)}`);
  }

  return {
    year,
    films: mergeDirectoryFilms([wd, wiki]),
    errors,
  };
}

/**
 * People photo + profile agent
 *
 * Discovers / refreshes Kannada actors & actresses portraits from open sources:
 *   TMDB → Wikidata P18 → Wikipedia → Google CSE (incl. social CDN image hits)
 * Also resolves public profile URLs via Google CSE (Instagram / X / IMDb / Wikipedia)
 * — never logs into or scrapes private social feeds.
 *
 *   pnpm --filter @chitrapata/database enrich:people
 *   pnpm --filter @chitrapata/database enrich:people -- --limit=50
 *   pnpm --filter @chitrapata/database enrich:people -- --missing-only
 *   pnpm --filter @chitrapata/database enrich:people -- --discover --query="Yash Kannada actor"
 *   pnpm --filter @chitrapata/database enrich:people -- --dry-run
 *   pnpm --filter @chitrapata/database enrich:people -- --refresh  (re-fetch even if portrait exists)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PersonProfession, PrismaClient } from '@prisma/client';
import {
  getPersonDetails,
  pickKannadaPersonMatch,
  searchPerson,
  slugify,
  tmdbImage,
} from '../src/tmdb/client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();
const UA = 'ChitrapataPeopleAgent/1.0 (Kannada cinema; portrait enrichment)';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const SPARQL = 'https://query.wikidata.org/sparql';

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!raw) return undefined;
  const n = Number(raw.split('=')[1]);
  return Number.isFinite(n) ? n : undefined;
}
function argStr(name: string): string | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  return raw ? raw.slice(name.length + 3) : undefined;
}
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithTimeout(url: string | URL, ms = 15_000): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ fetch: ${msg.slice(0, 100)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function commonsThumb(fileUrl: string, width = 600): string {
  try {
    const u = new URL(fileUrl);
    if (!u.searchParams.has('width')) u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return fileUrl;
  }
}

async function uniquePersonSlug(base: string): Promise<string> {
  let slug = slugify(base) || `person-${Date.now()}`;
  let n = 0;
  while (await prisma.person.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base)}-${n}`;
  }
  return slug;
}

async function sparqlPersonImages(): Promise<Map<string, string>> {
  const query = `
    SELECT ?itemLabel ?image WHERE {
      ?item wdt:P31 wd:Q5 .
      ?item wdt:P106/wdt:P279* ?occ .
      VALUES ?occ { wd:Q33999 wd:Q108005161 wd:Q2259451 }
      ?item wdt:P18 ?image .
      ?item ?rel ?film .
      ?film wdt:P31/wdt:P279* wd:Q11424 .
      { ?film wdt:P364 wd:Q33673 . } UNION { ?film wdt:P407 wd:Q33673 . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }
    LIMIT 2000
  `;
  const url = new URL(SPARQL);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  console.log('  Bulk Wikidata person images…');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      console.warn(`  Wikidata SPARQL failed (${res.status})`);
      return new Map();
    }
    const json = (await res.json()) as {
      results?: { bindings?: { itemLabel?: { value?: string }; image?: { value?: string } }[] };
    };
    const map = new Map<string, string>();
    for (const b of json.results?.bindings ?? []) {
      const name = b.itemLabel?.value?.trim();
      const image = b.image?.value;
      if (!name || !image || name.startsWith('Q')) continue;
      const key = name.toLowerCase();
      if (!map.has(key)) map.set(key, commonsThumb(image));
    }
    console.log(`  Wikidata person images: ${map.size}`);
    return map;
  } catch (err) {
    console.warn(`  Wikidata unavailable: ${err instanceof Error ? err.message.slice(0, 80) : err}`);
    return new Map();
  }
}

async function wikiPersonImage(name: string): Promise<string | null> {
  const candidates = [
    name,
    `${name} (actor)`,
    `${name} (actress)`,
    `${name} (Kannada actor)`,
    `${name} (Indian actor)`,
  ];
  for (const title of candidates) {
    const url = new URL(WIKI_API);
    url.searchParams.set('action', 'query');
    url.searchParams.set('titles', title);
    url.searchParams.set('prop', 'pageimages');
    url.searchParams.set('piprop', 'thumbnail');
    url.searchParams.set('pithumbsize', '800');
    url.searchParams.set('format', 'json');
    url.searchParams.set('redirects', '1');
    const res = await fetchWithTimeout(url);
    if (!res?.ok) continue;
    const json = (await res.json()) as {
      query?: { pages?: Record<string, { missing?: boolean; thumbnail?: { source?: string } }> };
    };
    const hit = Object.values(json.query?.pages ?? {}).find((p) => !p.missing && p.thumbnail?.source);
    if (hit?.thumbnail?.source) return hit.thumbnail.source;
    await sleep(60);
  }
  return null;
}

async function googleCseImage(query: string): Promise<string | null> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return null;
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', query);
  url.searchParams.set('searchType', 'image');
  url.searchParams.set('num', '5');
  url.searchParams.set('imgSize', 'large');
  url.searchParams.set('safe', 'active');
  url.searchParams.set('gl', 'in');
  const res = await fetchWithTimeout(url);
  if (!res?.ok) return null;
  const json = (await res.json()) as { items?: { link?: string }[]; error?: { message?: string } };
  if (json.error?.message) {
    console.warn(`  ⚠ CSE image: ${json.error.message}`);
    return null;
  }
  return json.items?.find((i) => i.link)?.link ?? null;
}

type SocialLinks = {
  wikipediaUrl?: string;
  instagramUrl?: string;
  twitterUrl?: string;
  imdbUrl?: string;
};

async function googleCseSocialProfiles(name: string): Promise<SocialLinks> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return {};

  const q = `"${name}" Kannada (actor OR actress) (instagram.com OR x.com OR twitter.com OR imdb.com OR wikipedia.org)`;
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', q);
  url.searchParams.set('num', '8');
  url.searchParams.set('gl', 'in');

  const res = await fetchWithTimeout(url);
  if (!res?.ok) return {};
  const json = (await res.json()) as { items?: { link?: string }[]; error?: { message?: string } };
  if (json.error?.message) {
    console.warn(`  ⚠ CSE web: ${json.error.message}`);
    return {};
  }

  const out: SocialLinks = {};
  for (const it of json.items ?? []) {
    const link = it.link;
    if (!link) continue;
    try {
      const host = new URL(link).hostname.replace(/^www\./, '');
      if (!out.instagramUrl && /(^|\.)instagram\.com$/i.test(host)) out.instagramUrl = link;
      else if (!out.twitterUrl && /(^|\.)(x|twitter)\.com$/i.test(host)) out.twitterUrl = link;
      else if (!out.imdbUrl && /(^|\.)imdb\.com$/i.test(host)) out.imdbUrl = link;
      else if (!out.wikipediaUrl && /(^|\.)wikipedia\.org$/i.test(host)) out.wikipediaUrl = link;
    } catch {
      /* ignore */
    }
  }
  return out;
}

function professionFromGender(gender: number): PersonProfession {
  // TMDB: 1 = female, 2 = male
  return gender === 1 ? PersonProfession.ACTRESS : PersonProfession.ACTOR;
}

async function upsertDiscoveredPerson(opts: {
  name: string;
  tmdbId?: number | null;
  portraitUrl?: string | null;
  bioEn?: string | null;
  profession: PersonProfession;
  dryRun: boolean;
}): Promise<{ id: string; created: boolean } | null> {
  const byTmdb = opts.tmdbId
    ? await prisma.person.findUnique({ where: { tmdbId: opts.tmdbId } })
    : null;
  const byName = byTmdb
    ? null
    : await prisma.person.findFirst({
        where: { nameEn: { equals: opts.name, mode: 'insensitive' } },
      });
  const existing = byTmdb ?? byName;
  if (existing) {
    if (!opts.dryRun) {
      await prisma.person.update({
        where: { id: existing.id },
        data: {
          ...(opts.tmdbId && !existing.tmdbId ? { tmdbId: opts.tmdbId } : {}),
          ...(opts.portraitUrl && !existing.portraitUrl
            ? { portraitUrl: opts.portraitUrl, portraitSource: 'tmdb', portraitAt: new Date() }
            : {}),
          ...(opts.bioEn && !existing.bioEn ? { bioEn: opts.bioEn } : {}),
          isDemo: false,
        },
      });
      await prisma.personRole.upsert({
        where: { personId_profession: { personId: existing.id, profession: opts.profession } },
        create: { personId: existing.id, profession: opts.profession, isPrimary: true },
        update: {},
      });
    }
    return { id: existing.id, created: false };
  }
  if (opts.dryRun) return { id: 'dry-run', created: true };
  const slug = await uniquePersonSlug(opts.name);
  const person = await prisma.person.create({
    data: {
      slug,
      nameEn: opts.name,
      tmdbId: opts.tmdbId ?? undefined,
      portraitUrl: opts.portraitUrl ?? undefined,
      portraitSource: opts.portraitUrl ? 'tmdb' : undefined,
      portraitAt: opts.portraitUrl ? new Date() : undefined,
      bioEn: opts.bioEn ?? undefined,
      isDemo: false,
      featured: false,
      roles: { create: { profession: opts.profession, isPrimary: true } },
    },
  });
  return { id: person.id, created: true };
}

async function main() {
  const dryRun = argFlag('dry-run');
  const missingOnly = argFlag('missing-only') || !argFlag('refresh');
  const discover = argFlag('discover');
  const limit = argNum('limit');
  const query = argStr('query');
  const hasGoogle = Boolean(process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim());
  const hasTmdb = Boolean(process.env.TMDB_API_KEY?.trim());

  console.log('People agent — Kannada actors & actresses (photos + public profiles)');
  console.log(
    `Sources: TMDB=${hasTmdb ? 'yes' : 'no'}, Wikidata/Wikipedia=yes, Google CSE=${hasGoogle ? 'yes' : 'no'}`,
  );
  console.log(
    `Mode: ${dryRun ? 'dry-run' : 'apply'} | ${missingOnly ? 'missing portraits / refresh off' : 'refresh'} | discover=${discover}`,
  );

  const stats = {
    discovered: 0,
    created: 0,
    portraitsFilled: 0,
    portraitsBySource: {} as Record<string, number>,
    socialLinked: 0,
    stillMissing: [] as string[],
  };
  const bump = (k: string) => {
    stats.portraitsBySource[k] = (stats.portraitsBySource[k] ?? 0) + 1;
  };

  // ── Optional discovery from Google / named query ─────────────────────
  if (discover || query) {
    const seeds = query
      ? [query]
      : [
          'Yash Kannada actor',
          'Darshan Thoogudeepa',
          'Puneeth Rajkumar',
          'Sudeep Kannada',
          'Rishab Shetty',
          'Rakshit Shetty',
          'Shiva Rajkumar',
          'Upendra Kannada',
          'Rashmika Mandanna',
          'Srinidhi Shetty',
          'Rachana Inder',
          'Ashika Ranganath',
          'Kannada film actors list',
        ];

    console.log(`\n── Discover (${seeds.length} queries) ──`);
    for (const q of seeds) {
      if (!hasTmdb) break;
      try {
        const clean = q.replace(/\s+Kannada.*$/i, '').replace(/\s+actor.*$/i, '').trim() || q;
        const { results } = await searchPerson({ query: clean });
        const pick = pickKannadaPersonMatch(results ?? [], clean);
        if (!pick) {
          console.log(`  · no TMDB person for “${q}”`);
          await sleep(200);
          continue;
        }
        const details = await getPersonDetails(pick.id);
        const portrait = tmdbImage(details.profile_path || pick.profile_path, 'w500');
        const profession = professionFromGender(details.gender || pick.gender);
        const up = await upsertDiscoveredPerson({
          name: details.name || pick.name,
          tmdbId: pick.id,
          portraitUrl: portrait,
          bioEn: details.biography || null,
          profession,
          dryRun,
        });
        stats.discovered += 1;
        if (up?.created) stats.created += 1;
        if (portrait) {
          stats.portraitsFilled += 1;
          bump('tmdb');
        }
        console.log(
          `  ✓ [${up?.created ? 'create' : 'match'}] ${details.name} (${profession}) tmdb=${pick.id}`,
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.warn(`  ⚠ discover “${q}”: ${msg.slice(0, 120)}`);
        await sleep(500);
      }
      await sleep(250);
    }
  }

  // Prefer featured / high-credit people missing social URL columns
  const where: Parameters<typeof prisma.person.findMany>[0] extends { where?: infer W } ? W : never = {
    AND: [
      {
        OR: [
          { roles: { some: { profession: { in: [PersonProfession.ACTOR, PersonProfession.ACTRESS] } } } },
          { castCredits: { some: {} } },
          { featured: true },
        ],
      },
    ],
  };
  if (missingOnly) {
    (where as { AND: object[] }).AND.push({ portraitUrl: null });
  } else if (!argFlag('refresh')) {
    (where as { AND: object[] }).AND.push({
      OR: [
        { instagramUrl: null },
        { twitterUrl: null },
        { wikipediaUrl: null },
        { imdbUrl: null },
      ],
    });
  }

  const people = await prisma.person.findMany({
    where,
    select: {
      id: true,
      nameEn: true,
      tmdbId: true,
      portraitUrl: true,
      wikipediaUrl: true,
      instagramUrl: true,
      twitterUrl: true,
      imdbUrl: true,
      featured: true,
      roles: { select: { profession: true, isPrimary: true } },
      _count: { select: { castCredits: true } },
    },
    orderBy: [
      { featured: 'desc' },
      { castCredits: { _count: 'desc' } },
      { nameEn: 'asc' },
    ],
    ...(limit != null ? { take: limit } : {}),
  });

  console.log(`\n── Enrich portraits (${people.length}) ──`);
  const wdMap = await sparqlPersonImages();

  for (const person of people) {
    let portrait: string | null = missingOnly ? null : person.portraitUrl;
    let source: string | null = null;

    // 1) Wikidata bulk
    if (!portrait) {
      const wd = wdMap.get(person.nameEn.toLowerCase());
      if (wd) {
        portrait = wd;
        source = 'wikidata';
      }
    }

    // 2) TMDB
    if (!portrait && hasTmdb) {
      try {
        let tmdbId = person.tmdbId;
        if (!tmdbId) {
          const { results } = await searchPerson({ query: person.nameEn });
          const pick = pickKannadaPersonMatch(results ?? [], person.nameEn);
          tmdbId = pick?.id ?? null;
          if (tmdbId && !dryRun) {
            try {
              await prisma.person.update({ where: { id: person.id }, data: { tmdbId } });
            } catch {
              /* unique conflict */
            }
          }
        }
        if (tmdbId) {
          const d = await getPersonDetails(tmdbId);
          const img = tmdbImage(d.profile_path, 'w500');
          if (img) {
            portrait = img;
            source = 'tmdb';
          }
          if (!dryRun && d.biography) {
            const fresh = await prisma.person.findUnique({
              where: { id: person.id },
              select: { bioEn: true },
            });
            if (!fresh?.bioEn) {
              await prisma.person.update({
                where: { id: person.id },
                data: { bioEn: d.biography.slice(0, 8000) },
              });
            }
          }
        }
      } catch (e) {
        console.warn(`  ⚠ TMDB ${person.nameEn}: ${e instanceof Error ? e.message.slice(0, 80) : e}`);
      }
      await sleep(150);
    }

    // 3) Wikipedia
    if (!portrait) {
      const wiki = await wikiPersonImage(person.nameEn);
      if (wiki) {
        portrait = wiki;
        source = 'wikipedia';
      }
      await sleep(80);
    }

    // 4) Google CSE — general + social-oriented image queries
    if (!portrait && hasGoogle) {
      const queries = [
        `"${person.nameEn}" Kannada actor portrait`,
        `"${person.nameEn}" Sandalwood actress photo`,
        `"${person.nameEn}" site:instagram.com`,
      ];
      for (const gq of queries) {
        const img = await googleCseImage(gq);
        if (img) {
          portrait = img;
          source = gq.includes('instagram') ? 'social_cse' : 'google_cse';
          break;
        }
        await sleep(200);
      }
    }

    // Social profile URLs (public pages only)
    let social: SocialLinks = {};
    if (hasGoogle && (!person.instagramUrl || !person.wikipediaUrl || !person.imdbUrl)) {
      social = await googleCseSocialProfiles(person.nameEn);
      await sleep(200);
    }

    const socialPatch = {
      ...(social.wikipediaUrl && !person.wikipediaUrl ? { wikipediaUrl: social.wikipediaUrl } : {}),
      ...(social.instagramUrl && !person.instagramUrl ? { instagramUrl: social.instagramUrl } : {}),
      ...(social.twitterUrl && !person.twitterUrl ? { twitterUrl: social.twitterUrl } : {}),
      ...(social.imdbUrl && !person.imdbUrl ? { imdbUrl: social.imdbUrl } : {}),
    };
    if (Object.keys(socialPatch).length) stats.socialLinked += 1;

    if (portrait && (missingOnly || !person.portraitUrl || argFlag('refresh'))) {
      stats.portraitsFilled += 1;
      if (source) bump(source);
      console.log(`  ✓ [${source}] ${person.nameEn}`);
      if (!dryRun) {
        await prisma.person.update({
          where: { id: person.id },
          data: {
            portraitUrl: portrait,
            portraitSource: source,
            portraitAt: new Date(),
            isDemo: false,
            ...socialPatch,
          },
        });
      }
    } else if (!portrait) {
      stats.stillMissing.push(person.nameEn);
      if (Object.keys(socialPatch).length && !dryRun) {
        await prisma.person.update({ where: { id: person.id }, data: socialPatch });
      }
      if (stats.stillMissing.length <= 15) {
        console.log(`  · miss ${person.nameEn}`);
      }
    } else if (Object.keys(socialPatch).length && !dryRun) {
      await prisma.person.update({ where: { id: person.id }, data: socialPatch });
      console.log(`  ~ social links ${person.nameEn}`);
    }
  }

  const report = {
    at: new Date().toISOString(),
    dryRun,
    missingOnly,
    discover,
    hasTmdb,
    hasGoogle,
    stats: {
      ...stats,
      stillMissingCount: stats.stillMissing.length,
    },
    sampleMissing: stats.stillMissing.slice(0, 40),
  };
  const outPath = path.resolve(__dirname, '../../../docs/people-enrichment.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n── Summary ──');
  console.log(`Discovered: ${stats.discovered} (created ${stats.created})`);
  console.log(`Portraits filled: ${stats.portraitsFilled}`, stats.portraitsBySource);
  console.log(`Social profiles linked: ${stats.socialLinked}`);
  console.log(`Still missing portraits: ${stats.stillMissing.length}`);
  console.log(`Report: ${outPath}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

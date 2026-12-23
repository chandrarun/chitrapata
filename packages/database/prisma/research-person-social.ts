/**
 * Chitrapata Kannada Cinema Social Media Research Agent
 *
 * Evidence-first research for official social profiles + usable portraits.
 * Never invents accounts or image URLs. Does not scrape behind login walls.
 *
 *   pnpm --filter @chitrapata/database research:person-social -- --id=<uuid>
 *   pnpm --filter @chitrapata/database research:person-social -- --name="Yash" --type=Actor
 *   pnpm --filter @chitrapata/database research:person-social -- --id=<uuid> --apply
 *   pnpm --filter @chitrapata/database research:person-social -- --id=<uuid> --json-out=report.json
 *
 * --apply only writes:
 *   - social URLs with confidence >= 0.7 and isOfficial true
 *   - portrait when rightsStatus === "verified" and identityConfidence >= 0.75
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PersonProfession, PrismaClient } from '@prisma/client';
import { getPersonDetails, pickKannadaPersonMatch, searchPerson, tmdbImage } from '../src/tmdb/client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();
const UA = 'ChitrapataSocialResearchAgent/1.0 (Kannada cinema; evidence-only; +https://chitrapata.local)';
const SPARQL = 'https://query.wikidata.org/sparql';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';

type Platform =
  | 'instagram'
  | 'x'
  | 'facebook'
  | 'youtube'
  | 'website'
  | 'wikipedia'
  | 'imdb'
  | 'tmdb'
  | 'wikimedia_commons'
  | 'other';

type RightsStatus = 'verified' | 'unknown' | 'restricted';

type SocialProfile = {
  platform: Platform;
  username: string;
  profileUrl: string;
  isOfficial: boolean;
  verificationEvidence: string[];
  confidence: number;
};

type PhotoCandidate = {
  imageUrl: string;
  sourcePlatform: string;
  sourcePostUrl: string;
  publishedAt: string;
  caption: string;
  photographer: string;
  license: string;
  rightsStatus: RightsStatus;
  isOfficialSource: boolean;
  qualityScore: number;
  recencyScore: number;
  identityConfidence: number;
};

type ResearchReport = {
  person: {
    name: string;
    personType: string;
    chitrapataPersonId: string;
    /** @deprecated Alias for chitrapataPersonId (legacy C2A prompt field). */
    c2aPersonId: string;
  };
  socialProfiles: SocialProfile[];
  photos: PhotoCandidate[];
  recommendedPhoto: {
    imageUrl: string;
    sourcePostUrl: string;
    sourcePlatform: string;
    publishedAt: string;
    rightsStatus: RightsStatus | '';
    reason: string;
  };
  verification: {
    officialAccountConfidence: number;
    photoIdentityConfidence: number;
    sourcesChecked: string[];
    needsHumanReview: boolean;
    reviewReason: string;
  };
};

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argStr(name: string): string | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  return raw ? raw.slice(name.length + 3) : undefined;
}

async function fetchJson<T>(url: string | URL, ms = 20_000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': UA },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function professionLabel(p?: PersonProfession | null): string {
  if (!p) return 'Technician';
  const map: Partial<Record<PersonProfession, string>> = {
    ACTOR: 'Actor',
    ACTRESS: 'Actress',
    DIRECTOR: 'Director',
    PRODUCER: 'Producer',
    WRITER: 'Writer',
    MUSIC_DIRECTOR: 'Music Director',
  };
  return map[p] ?? 'Technician';
}

function normalizePersonType(raw?: string): string {
  if (!raw) return '';
  const t = raw.trim().toLowerCase();
  if (t.includes('actress')) return 'Actress';
  if (t.includes('actor')) return 'Actor';
  if (t.includes('director') && !t.includes('music')) return 'Director';
  if (t.includes('producer')) return 'Producer';
  if (t.includes('writer') || t.includes('screenplay')) return 'Writer';
  if (t.includes('music')) return 'Music Director';
  return 'Technician';
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function usernameFromSocialUrl(platform: Platform, url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    if (platform === 'youtube') {
      const handle = parts.find((p) => p.startsWith('@')) ?? parts[0] ?? '';
      return handle.replace(/^@/, '');
    }
    return (parts[0] ?? '').replace(/^@/, '');
  } catch {
    return '';
  }
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function daysSince(iso: string): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return (Date.now() - t) / (1000 * 60 * 60 * 24);
}

function recencyScoreFromDate(iso: string): number {
  const d = daysSince(iso);
  if (d == null) return 0.35;
  if (d <= 365) return clamp01(1 - d / 365);
  if (d <= 365 * 3) return 0.25;
  return 0.1;
}

type WdSocial = {
  instagram?: string;
  twitter?: string;
  facebook?: string;
  youtube?: string;
  website?: string;
  image?: string;
  wikipedia?: string;
};

async function wikidataSocialBundle(name: string): Promise<WdSocial> {
  const safe = name.replace(/"/g, '');
  const query = `
    SELECT ?instagram ?twitter ?facebook ?youtube ?website ?image ?article WHERE {
      ?item wdt:P31 wd:Q5 .
      ?item rdfs:label "${safe}"@en .
      OPTIONAL { ?item wdt:P2003 ?instagram . }
      OPTIONAL { ?item wdt:P2002 ?twitter . }
      OPTIONAL { ?item wdt:P2013 ?facebook . }
      OPTIONAL { ?item wdt:P2397 ?youtube . }
      OPTIONAL { ?item wdt:P856 ?website . }
      OPTIONAL { ?item wdt:P18 ?image . }
      OPTIONAL {
        ?article schema:about ?item .
        ?article schema:isPartOf <https://en.wikipedia.org/> .
      }
    }
    LIMIT 5
  `;
  const url = new URL(SPARQL);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  const json = await fetchJson<{
    results?: {
      bindings?: Record<string, { value?: string }>[];
    };
  }>(url, 30_000);
  const row = json?.results?.bindings?.[0];
  if (!row) return {};
  return {
    instagram: row.instagram?.value,
    twitter: row.twitter?.value,
    facebook: row.facebook?.value,
    youtube: row.youtube?.value,
    website: row.website?.value,
    image: row.image?.value,
    wikipedia: row.article?.value,
  };
}

async function commonsLicense(fileTitleOrUrl: string): Promise<{ license: string; artist: string } | null> {
  let title = fileTitleOrUrl;
  if (fileTitleOrUrl.includes('wikimedia.org') || fileTitleOrUrl.includes('wikipedia.org')) {
    const m = fileTitleOrUrl.match(/\/([^/]+\.(jpe?g|png|webp|gif))/i);
    if (m) title = `File:${decodeURIComponent(m[1])}`;
  }
  if (!title.startsWith('File:')) title = `File:${title}`;
  const url = new URL(WIKI_API);
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('titles', title);
  url.searchParams.set('iiprop', 'extmetadata|url');
  url.searchParams.set('iiurlwidth', '800');
  const json = await fetchJson<{
    query?: {
      pages?: Record<
        string,
        {
          imageinfo?: {
            url?: string;
            extmetadata?: {
              LicenseShortName?: { value?: string };
              Artist?: { value?: string };
              DateTime?: { value?: string };
            };
          }[];
        }
      >;
    };
  }>(url);
  const page = Object.values(json?.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const license = info.extmetadata?.LicenseShortName?.value?.replace(/<[^>]+>/g, '') ?? '';
  const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '') ?? '';
  return { license, artist };
}

function rightsFromCommonsLicense(license: string): RightsStatus {
  const l = license.toLowerCase();
  if (!l) return 'unknown';
  if (l.includes('public domain') || l.includes('cc0') || l.includes('cc-by') || l.includes('cc by')) {
    if (l.includes('nc') || l.includes('nd')) return 'restricted';
    return 'verified';
  }
  if (l.includes('fair use') || l.includes('nonfree')) return 'restricted';
  return 'unknown';
}

async function wikiSummaryPortrait(name: string): Promise<{
  imageUrl?: string;
  pageUrl?: string;
  extract?: string;
} | null> {
  const url = new URL(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`);
  const json = await fetchJson<{
    type?: string;
    content_urls?: { desktop?: { page?: string } };
    originalimage?: { source?: string };
    thumbnail?: { source?: string };
    extract?: string;
  }>(url);
  if (!json || json.type === 'disambiguation') return null;
  return {
    imageUrl: json.originalimage?.source || json.thumbnail?.source,
    pageUrl: json.content_urls?.desktop?.page,
    extract: json.extract,
  };
}

type CseItem = { title?: string; link?: string; snippet?: string; displayLink?: string };

async function googleCseWeb(query: string): Promise<CseItem[]> {
  const key = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return [];
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', key);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', query);
  url.searchParams.set('num', '8');
  url.searchParams.set('gl', 'in');
  const json = await fetchJson<{ items?: CseItem[]; error?: { message?: string } }>(url);
  if (json?.error?.message) {
    console.error(JSON.stringify({ warning: `CSE: ${json.error.message}` }));
    return [];
  }
  return json?.items ?? [];
}

function classifySocialLink(link: string): { platform: Platform; profileUrl: string } | null {
  const host = hostOf(link);
  if (!host) return null;
  if (host.endsWith('instagram.com')) return { platform: 'instagram', profileUrl: link.split('?')[0]! };
  if (host.endsWith('x.com') || host.endsWith('twitter.com'))
    return { platform: 'x', profileUrl: link.split('?')[0]!.replace('twitter.com', 'x.com') };
  if (host.endsWith('facebook.com') || host.endsWith('fb.com'))
    return { platform: 'facebook', profileUrl: link.split('?')[0]! };
  if (host.endsWith('youtube.com') || host.endsWith('youtu.be'))
    return { platform: 'youtube', profileUrl: link.split('?')[0]! };
  if (host.endsWith('imdb.com')) return { platform: 'imdb', profileUrl: link.split('?')[0]! };
  if (host.endsWith('wikipedia.org')) return { platform: 'wikipedia', profileUrl: link.split('?')[0]! };
  return null;
}

function mergeProfile(
  map: Map<string, SocialProfile>,
  next: SocialProfile,
) {
  const key = `${next.platform}:${next.username.toLowerCase() || next.profileUrl}`;
  const prev = map.get(key);
  if (!prev) {
    map.set(key, next);
    return;
  }
  const evidence = [...new Set([...prev.verificationEvidence, ...next.verificationEvidence])];
  const confidence = Math.max(prev.confidence, next.confidence);
  map.set(key, {
    ...prev,
    isOfficial: prev.isOfficial || next.isOfficial,
    verificationEvidence: evidence,
    confidence,
  });
}

async function researchPerson(opts: {
  id?: string;
  name?: string;
  personType?: string;
  aliases?: string[];
}): Promise<ResearchReport> {
  const sourcesChecked: string[] = [];
  const profiles = new Map<string, SocialProfile>();
  const photos: PhotoCandidate[] = [];

  const person = opts.id
    ? await prisma.person.findUnique({
        where: { id: opts.id },
        include: {
          roles: true,
          aliases: true,
        },
      })
    : opts.name
      ? await prisma.person.findFirst({
          where: {
            OR: [
              { nameEn: { equals: opts.name, mode: 'insensitive' } },
              { nameKn: { equals: opts.name, mode: 'insensitive' } },
              { aliases: { some: { alias: { equals: opts.name, mode: 'insensitive' } } } },
            ],
          },
          include: { roles: true, aliases: true },
        })
      : null;

  const name = person?.nameEn || opts.name || '';
  if (!name) {
    return emptyReport('', opts.personType || '', '', ['input'], true, 'Person name or Chitrapata person ID is required.');
  }

  const primaryRole =
    person?.roles.find((r) => r.isPrimary)?.profession ?? person?.roles[0]?.profession ?? null;
  const personType = opts.personType || professionLabel(primaryRole);
  const personId = person?.id ?? '';
  const aliases = [
    ...(opts.aliases ?? []),
    ...(person?.aliases?.map((a) => a.alias) ?? []),
    person?.nameKn ?? '',
  ].filter(Boolean);

  // Seed existing DB links as candidates (not auto-official without corroboration)
  if (person?.instagramUrl) {
    mergeProfile(profiles, {
      platform: 'instagram',
      username: usernameFromSocialUrl('instagram', person.instagramUrl),
      profileUrl: person.instagramUrl,
      isOfficial: false,
      verificationEvidence: ['present_in_chitrapata_db'],
      confidence: 0.4,
    });
  }
  if (person?.twitterUrl) {
    mergeProfile(profiles, {
      platform: 'x',
      username: usernameFromSocialUrl('x', person.twitterUrl),
      profileUrl: person.twitterUrl,
      isOfficial: false,
      verificationEvidence: ['present_in_chitrapata_db'],
      confidence: 0.4,
    });
  }
  if (person?.wikipediaUrl) {
    mergeProfile(profiles, {
      platform: 'wikipedia',
      username: '',
      profileUrl: person.wikipediaUrl,
      isOfficial: true,
      verificationEvidence: ['present_in_chitrapata_db'],
      confidence: 0.7,
    });
  }
  if (person?.imdbUrl) {
    mergeProfile(profiles, {
      platform: 'imdb',
      username: '',
      profileUrl: person.imdbUrl,
      isOfficial: true,
      verificationEvidence: ['present_in_chitrapata_db'],
      confidence: 0.65,
    });
  }

  // ── Wikidata structured properties (strong evidence) ─────────────────
  sourcesChecked.push('wikidata');
  const wd = await wikidataSocialBundle(name);
  if (wd.instagram) {
    const profileUrl = `https://www.instagram.com/${wd.instagram.replace(/^@/, '')}/`;
    mergeProfile(profiles, {
      platform: 'instagram',
      username: wd.instagram.replace(/^@/, ''),
      profileUrl,
      isOfficial: true,
      verificationEvidence: ['wikidata_P2003'],
      confidence: 0.9,
    });
  }
  if (wd.twitter) {
    const profileUrl = `https://x.com/${wd.twitter.replace(/^@/, '')}`;
    mergeProfile(profiles, {
      platform: 'x',
      username: wd.twitter.replace(/^@/, ''),
      profileUrl,
      isOfficial: true,
      verificationEvidence: ['wikidata_P2002'],
      confidence: 0.9,
    });
  }
  if (wd.facebook) {
    const profileUrl = wd.facebook.startsWith('http')
      ? wd.facebook
      : `https://www.facebook.com/${wd.facebook}`;
    mergeProfile(profiles, {
      platform: 'facebook',
      username: usernameFromSocialUrl('facebook', profileUrl),
      profileUrl,
      isOfficial: true,
      verificationEvidence: ['wikidata_P2013'],
      confidence: 0.85,
    });
  }
  if (wd.youtube) {
    const profileUrl = wd.youtube.startsWith('http')
      ? wd.youtube
      : `https://www.youtube.com/channel/${wd.youtube}`;
    mergeProfile(profiles, {
      platform: 'youtube',
      username: usernameFromSocialUrl('youtube', profileUrl),
      profileUrl,
      isOfficial: true,
      verificationEvidence: ['wikidata_P2397'],
      confidence: 0.85,
    });
  }
  if (wd.website) {
    mergeProfile(profiles, {
      platform: 'website',
      username: '',
      profileUrl: wd.website,
      isOfficial: true,
      verificationEvidence: ['wikidata_P856'],
      confidence: 0.88,
    });
  }
  if (wd.wikipedia) {
    mergeProfile(profiles, {
      platform: 'wikipedia',
      username: '',
      profileUrl: wd.wikipedia,
      isOfficial: true,
      verificationEvidence: ['wikidata_sitelink'],
      confidence: 0.9,
    });
  }
  if (wd.image) {
    sourcesChecked.push('wikimedia_commons');
    const meta = await commonsLicense(wd.image);
    const license = meta?.license ?? '';
    const rightsStatus = rightsFromCommonsLicense(license);
    photos.push({
      imageUrl: wd.image.includes('Special:FilePath')
        ? wd.image
        : `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(path.basename(wd.image))}?width=800`,
      sourcePlatform: 'wikimedia_commons',
      sourcePostUrl: wd.image,
      publishedAt: '',
      caption: `${name} — Wikidata P18`,
      photographer: meta?.artist ?? '',
      license,
      rightsStatus,
      isOfficialSource: true,
      qualityScore: 0.8,
      recencyScore: 0.35,
      identityConfidence: 0.9,
    });
  }

  // ── Wikipedia REST summary portrait ──────────────────────────────────
  sourcesChecked.push('wikipedia');
  const wiki = await wikiSummaryPortrait(name);
  if (wiki?.pageUrl) {
    mergeProfile(profiles, {
      platform: 'wikipedia',
      username: '',
      profileUrl: wiki.pageUrl,
      isOfficial: true,
      verificationEvidence: ['wikipedia_rest_summary'],
      confidence: 0.85,
    });
  }
  if (wiki?.imageUrl) {
    const meta = await commonsLicense(wiki.imageUrl);
    const license = meta?.license ?? '';
    photos.push({
      imageUrl: wiki.imageUrl,
      sourcePlatform: 'wikipedia',
      sourcePostUrl: wiki.pageUrl ?? '',
      publishedAt: '',
      caption: wiki.extract?.slice(0, 180) ?? '',
      photographer: meta?.artist ?? '',
      license,
      rightsStatus: license ? rightsFromCommonsLicense(license) : 'unknown',
      isOfficialSource: true,
      qualityScore: 0.75,
      recencyScore: 0.35,
      identityConfidence: 0.85,
    });
  }

  // ── TMDB profile image (CDN link; display rights via TMDB ToS) ───────
  if (process.env.TMDB_API_KEY?.trim()) {
    sourcesChecked.push('tmdb');
    try {
      let tmdbId = person?.tmdbId ?? null;
      if (!tmdbId) {
        const { results } = await searchPerson({ query: name });
        const pick = pickKannadaPersonMatch(results ?? [], name);
        tmdbId = pick?.id ?? null;
      }
      if (tmdbId) {
        const details = await getPersonDetails(tmdbId);
        const img = tmdbImage(details.profile_path, 'w500');
        if (img) {
          photos.push({
            imageUrl: img,
            sourcePlatform: 'tmdb',
            sourcePostUrl: `https://www.themoviedb.org/person/${tmdbId}`,
            publishedAt: '',
            caption: details.name || name,
            photographer: '',
            license: 'TMDB API terms — link/embed CDN URL; do not re-host without compliance',
            rightsStatus: 'verified',
            isOfficialSource: true,
            qualityScore: 0.85,
            recencyScore: 0.4,
            identityConfidence: 0.9,
          });
        }
        await sleep(120);
      }
    } catch {
      /* ignore */
    }
  }

  // ── Google CSE — candidates only (username similarity ≠ official) ────
  if (process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim()) {
    sourcesChecked.push('google_cse');
    const typeHint = personType || 'Kannada cinema';
    const q = `"${name}" ${typeHint} (instagram.com OR x.com OR facebook.com OR youtube.com)`;
    const items = await googleCseWeb(q);
    for (const it of items) {
      if (!it.link) continue;
      const classified = classifySocialLink(it.link);
      if (!classified) {
        // Possible personal/production site
        const host = hostOf(it.link);
        if (host && !host.includes('google.') && it.link.startsWith('http')) {
          const nameHit = name.toLowerCase().split(/\s+/).some((p) => p.length > 2 && it.link!.toLowerCase().includes(p));
          if (nameHit) {
            mergeProfile(profiles, {
              platform: 'website',
              username: '',
              profileUrl: it.link.split('?')[0]!,
              isOfficial: false,
              verificationEvidence: ['google_cse_candidate', `title:${it.title ?? ''}`],
              confidence: 0.35,
            });
          }
        }
        continue;
      }
      const uname = usernameFromSocialUrl(classified.platform, classified.profileUrl);
      const nameToken = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const userToken = uname.toLowerCase().replace(/[^a-z0-9]/g, '');
      const similar = Boolean(userToken && nameToken && (userToken.includes(nameToken.slice(0, 4)) || nameToken.includes(userToken.slice(0, 4))));
      mergeProfile(profiles, {
        platform: classified.platform,
        username: uname,
        profileUrl: classified.profileUrl,
        isOfficial: false,
        verificationEvidence: [
          'google_cse_candidate',
          similar ? 'username_name_similarity_weak' : 'username_unverified',
          `snippet:${(it.snippet ?? '').slice(0, 80)}`,
        ],
        // CSE alone is never enough for official
        confidence: similar ? 0.45 : 0.3,
      });
    }
    await sleep(150);
  }

  // Cross-link boost: if Wikidata already marked Instagram official, boost CSE duplicate
  for (const p of profiles.values()) {
    if (p.verificationEvidence.some((e) => e.startsWith('wikidata_'))) {
      p.isOfficial = true;
      p.confidence = Math.max(p.confidence, 0.85);
    }
  }

  const socialProfiles = [...profiles.values()].sort((a, b) => b.confidence - a.confidence);

  // Prefer verified-rights photos; score by identity * quality * recency
  const scored = [...photos].sort((a, b) => {
    const wa =
      (a.rightsStatus === 'verified' ? 1 : a.rightsStatus === 'unknown' ? 0.3 : 0) *
      a.identityConfidence *
      a.qualityScore *
      (0.5 + 0.5 * a.recencyScore);
    const wb =
      (b.rightsStatus === 'verified' ? 1 : b.rightsStatus === 'unknown' ? 0.3 : 0) *
      b.identityConfidence *
      b.qualityScore *
      (0.5 + 0.5 * b.recencyScore);
    return wb - wa;
  });

  const bestVerified = scored.find((p) => p.rightsStatus === 'verified' && p.identityConfidence >= 0.75);
  const recommended = bestVerified ?? scored[0];

  const officialProfiles = socialProfiles.filter((p) => p.isOfficial && p.confidence >= 0.7);
  const officialAccountConfidence = officialProfiles.length
    ? officialProfiles.reduce((s, p) => s + p.confidence, 0) / officialProfiles.length
    : socialProfiles[0]?.confidence ?? 0;

  const photoIdentityConfidence = recommended?.identityConfidence ?? 0;

  let needsHumanReview = false;
  const reasons: string[] = [];
  if (!personId) {
    needsHumanReview = true;
    reasons.push('Person not resolved to a Chitrapata database ID.');
  }
  if (officialProfiles.length === 0) {
    needsHumanReview = true;
    reasons.push('No social account met multi-signal official verification (Wikidata/site evidence).');
  }
  if (!recommended || recommended.rightsStatus !== 'verified') {
    needsHumanReview = true;
    reasons.push('No portrait with verified reuse rights; do not auto-publish unknown/restricted images.');
  }

  return {
    person: {
      name,
      personType,
      chitrapataPersonId: personId,
      c2aPersonId: personId,
    },
    socialProfiles,
    photos: scored,
    recommendedPhoto: recommended
      ? {
          imageUrl: recommended.imageUrl,
          sourcePostUrl: recommended.sourcePostUrl,
          sourcePlatform: recommended.sourcePlatform,
          publishedAt: recommended.publishedAt,
          rightsStatus: recommended.rightsStatus,
          reason: bestVerified
            ? 'Highest-scoring portrait with verified rights and strong identity confidence.'
            : 'Best available candidate — rights not verified for automatic publish.',
        }
      : {
          imageUrl: '',
          sourcePostUrl: '',
          sourcePlatform: '',
          publishedAt: '',
          rightsStatus: '',
          reason: 'No suitable photograph found from allowed sources.',
        },
    verification: {
      officialAccountConfidence: Number(officialAccountConfidence.toFixed(3)),
      photoIdentityConfidence: Number(photoIdentityConfidence.toFixed(3)),
      sourcesChecked,
      needsHumanReview,
      reviewReason: needsHumanReview ? reasons.join(' ') : '',
    },
  };
}

function emptyReport(
  name: string,
  personType: string,
  id: string,
  sourcesChecked: string[],
  needsHumanReview: boolean,
  reviewReason: string,
): ResearchReport {
  return {
    person: { name, personType, chitrapataPersonId: id, c2aPersonId: id },
    socialProfiles: [],
    photos: [],
    recommendedPhoto: {
      imageUrl: '',
      sourcePostUrl: '',
      sourcePlatform: '',
      publishedAt: '',
      rightsStatus: '',
      reason: reviewReason,
    },
    verification: {
      officialAccountConfidence: 0,
      photoIdentityConfidence: 0,
      sourcesChecked,
      needsHumanReview,
      reviewReason,
    },
  };
}

async function applySafeUpdates(report: ResearchReport) {
  const id = report.person.chitrapataPersonId;
  if (!id) throw new Error('Cannot apply: missing chitrapataPersonId');

  const data: {
    instagramUrl?: string;
    twitterUrl?: string;
    wikipediaUrl?: string;
    imdbUrl?: string;
    portraitUrl?: string;
    portraitSource?: string;
    portraitAt?: Date;
  } = {};

  for (const p of report.socialProfiles) {
    if (!p.isOfficial || p.confidence < 0.7) continue;
    if (p.platform === 'instagram' && p.profileUrl) data.instagramUrl = p.profileUrl;
    if (p.platform === 'x' && p.profileUrl) data.twitterUrl = p.profileUrl;
    if (p.platform === 'wikipedia' && p.profileUrl) data.wikipediaUrl = p.profileUrl;
    if (p.platform === 'imdb' && p.profileUrl) data.imdbUrl = p.profileUrl;
  }

  const photo = report.recommendedPhoto;
  if (
    photo.imageUrl &&
    photo.rightsStatus === 'verified' &&
    report.verification.photoIdentityConfidence >= 0.75
  ) {
    data.portraitUrl = photo.imageUrl;
    data.portraitSource = photo.sourcePlatform || 'research_agent';
    data.portraitAt = new Date();
  }

  if (Object.keys(data).length === 0) {
    return { applied: false, reason: 'Nothing met apply thresholds.' };
  }
  await prisma.person.update({ where: { id }, data });
  return { applied: true, data };
}

async function ensurePersonSocialColumns() {
  // Heal drift if migration was recorded but columns missing
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "wikipediaUrl" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "instagramUrl" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "twitterUrl" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "imdbUrl" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "portraitSource" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "portraitAt" TIMESTAMP(3)`);
}

async function main() {
  await ensurePersonSocialColumns();

  const id = argStr('id');
  const name = argStr('name');
  const personType = normalizePersonType(argStr('type'));
  const aliasesRaw = argStr('aliases');
  const aliases = aliasesRaw ? aliasesRaw.split('|').map((s) => s.trim()).filter(Boolean) : [];
  const apply = argFlag('apply');
  const jsonOut = argStr('json-out');

  const report = await researchPerson({ id, name, personType, aliases });

  if (apply) {
    const result = await applySafeUpdates(report);
    (report as ResearchReport & { applyResult?: unknown }).applyResult = result;
  }

  const text = JSON.stringify(report, null, 2);
  if (jsonOut) {
    fs.writeFileSync(path.resolve(jsonOut), text, 'utf8');
  }
  process.stdout.write(`${text}\n`);
}

main()
  .catch((e) => {
    const report = emptyReport(
      argStr('name') ?? '',
      normalizePersonType(argStr('type')),
      argStr('id') ?? '',
      [],
      true,
      e instanceof Error ? e.message : String(e),
    );
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

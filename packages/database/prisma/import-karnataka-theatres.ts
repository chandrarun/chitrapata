/**
 * Import cinema theatres across all of Karnataka from OpenStreetMap and Overture Maps
 * (plus Foursquare OS Places when extracted). Existing theatres are never overwritten;
 * only a missing district is filled in.
 *
 * Usage:
 *   uv run --with duckdb python prisma/extract-karnataka-cinemas.py <dir>
 *   pnpm --filter @chitrapata/database import:theatres <dir> [--apply]
 *
 * Without --apply the script only reports what it would add.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient, type Prisma } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const dataDir = path.resolve(args.find((a) => !a.startsWith('--')) ?? '.');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const KARNATAKA = 'area["name:en"="Karnataka"]["admin_level"="4"]->.a;';

type Point = { lat: number; lon: number };
type OsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: Point;
  tags?: Record<string, string>;
  members?: { type: string; role: string; geometry?: Point[] }[];
};

type PlaceRow = {
  id: string;
  name: string | null;
  confidence: number;
  operating_status: string | null;
  address: string | null;
  locality: string | null;
  website: string | null;
  brand: string | null;
  lat: number;
  lon: number;
};

type Candidate = {
  source: 'osm' | 'overture' | 'foursquare';
  sourceId: string;
  name: string;
  address: string | null;
  locality: string | null;
  operator: string | null;
  website: string | null;
  lat: number;
  lon: number;
};

async function overpass(cacheName: string, query: string): Promise<OsmElement[]> {
  const cache = path.join(dataDir, cacheName);
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8')).elements;
  let lastErr: unknown;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'ChitrapataCinemaIntelligence/0.2 (theatre directory; ODbL)',
        },
        body: 'data=' + encodeURIComponent(`[out:json][timeout:180];${KARNATAKA}${query}`),
        signal: AbortSignal.timeout(200_000),
      });
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const text = await res.text();
      const elements = JSON.parse(text).elements as OsmElement[];
      if (!elements.length) throw new Error(`Overpass returned nothing for ${cacheName}`);
      fs.writeFileSync(cache, text);
      return elements;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function readPlaces(file: string): PlaceRow[] {
  const p = path.join(dataDir, file);
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as PlaceRow[]) : [];
}

function distanceM(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

const DISTRICT_NAMES: Record<string, string> = {
  'Mysuru District': 'Mysuru',
  Coorg: 'Kodagu',
  Shimoga: 'Shivamogga',
  Davanagere: 'Davangere',
};

const CITY_NAMES: Record<string, string> = {
  hubli: 'Hubballi',
  bangalore: 'Bengaluru',
  bengalooru: 'Bengaluru',
  mysore: 'Mysuru',
  mangalore: 'Mangaluru',
  shimoga: 'Shivamogga',
  davanagere: 'Davangere',
  belgaum: 'Belagavi',
  gulbarga: 'Kalaburagi',
  tumkur: 'Tumakuru',
  bijapur: 'Vijayapura',
  bellary: 'Ballari',
  bagalkot: 'Bagalkote',
  hospet: 'Hosapete',
  chikmagalur: 'Chikkamagaluru',
  chamarajanagara: 'Chamarajanagar',
  ranibennur: 'Ranebennur',
  'gadag-betageri': 'Gadag',
  'hale hagari bommanahalli': 'Hagaribommanahalli',
  tipaturu: 'Tiptur',
  yadgiri: 'Yadgir',
  koppala: 'Koppal',
  sanduru: 'Sandur',
  lingsugur: 'Lingasugur',
  chikodi: 'Chikkodi',
  sorab: 'Soraba',
};

function canonicalCity(name: string): string {
  const clean = name.replace(/\s+(sub-district|taluku?|taluk|rural|urban)$/i, '').trim();
  return CITY_NAMES[clean.toLowerCase()] ?? clean;
}

type District = { name: string; segs: [number, number, number, number][]; box: [number, number, number, number] };

function toDistrict(e: OsmElement): District {
  const segs: District['segs'] = [];
  const box: District['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of e.members ?? []) {
    if (m.type !== 'way' || !m.geometry || (m.role !== 'outer' && m.role !== 'inner')) continue;
    for (let i = 0; i < m.geometry.length; i++) {
      const p = m.geometry[i]!;
      box[0] = Math.min(box[0], p.lon);
      box[1] = Math.min(box[1], p.lat);
      box[2] = Math.max(box[2], p.lon);
      box[3] = Math.max(box[3], p.lat);
      if (i > 0) segs.push([m.geometry[i - 1]!.lon, m.geometry[i - 1]!.lat, p.lon, p.lat]);
    }
  }
  const raw = e.tags?.['name:en'] ?? e.tags?.name ?? 'Unknown';
  return { name: DISTRICT_NAMES[raw] ?? raw, segs, box };
}

function districtOf(p: Point, districts: District[]): string | null {
  for (const d of districts) {
    const [w, s, e, n] = d.box;
    if (p.lon < w || p.lon > e || p.lat < s || p.lat > n) continue;
    let inside = false;
    for (const [x1, y1, x2, y2] of d.segs) {
      if (y1 > p.lat !== y2 > p.lat && p.lon < ((x2 - x1) * (p.lat - y1)) / (y2 - y1) + x1) inside = !inside;
    }
    if (inside) return d.name;
  }
  return null;
}

const CINEMA_NAME =
  /theat|theter|threater|talki|talky|takies|cinema|cinima|cineplex|cine ?world|cine ?park|cine ?house|cine ?hub|multiplex|megaplex|superplex|chitra ?mandir|chithra ?mandir|chitralaya|picture (palace|house)|film (cent|house|hall|theat)|movie ?(time|house|hall|hub|max|plex|land)|\bpvr\b|\binox\b|cinepolis|cinephile|\bimax\b|\bmiraj\b|moviz|moviemax|gopalan cinemas|swagath|\btent\b|ಚಿತ್ರಮಂದಿರ|ಚಿತ್ರ ಮಂದಿರ|ಥಿಯೇಟರ್|ಟಾಕೀಸ್|ಸಿನಿಮಾ/i;

const NOT_A_THEATRE =
  /private|mini ?theat|home ?theat|drive[- ]?in|closed|demolished|institute|academy|school|studio|production|distribut|creation|fans?\b|association|club|review|news|channel|media|advertis|marketing|ticket|booking|office|restaurant|hotel|cafe|store|shop|taxi|hospital|clinic|drama|ranga ?mandir|auditorium|reality|\b(5|7|9|12)d\b|kannada (cinema|movies)|^(the )?(cinema|theatre|theater|multiplex|movie|talkie)s?$/i;

/** Chains that no longer operate under these names; listings for them are stale. */
const DEFUNCT_CHAIN = /\b(carnival|fame|fun cinemas?|cinemax|spi cinemas?|big cinemas?)\b/i;

function cleanName(raw: string): string {
  let name = raw.split(/\s*\|\|?\s*/)[0]!.replace(/\s+/g, ' ').trim();
  name = name.replace(/^screen\s*\d+\s*[,:-]?\s*/i, '');
  name = name.replace(/^(inox) leisure (ltd|limited)\.?$/i, 'INOX');
  if (name === name.toLowerCase() && /[a-z]/.test(name)) {
    name = name.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }
  return name.slice(0, 200);
}

function cleanWebsite(raw: string | null | undefined): string | null {
  const v = raw?.trim();
  if (!v) return null;
  const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  return /^https?:\/\/[^\s]+\.[^\s]+$/i.test(url) && url.length <= 500 ? url : null;
}

function cleanAddress(raw: string | null | undefined): string | null {
  const v = raw?.replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, '');
  return v && v.length > 3 && !/^(road|cinema|unknown.*)$/i.test(v) ? v.slice(0, 500) : null;
}

const STOP_WORDS = new Set([
  'the', 'sri', 'shri', 'sree', 'shree', 'theatre', 'theater', 'theatres', 'theaters', 'talkies', 'talkie',
  'cinema', 'cinemas', 'cinemahall', 'hall', 'movie', 'movies', 'film', 'multiplex', 'cineplex', 'chitramandira',
  'chithramandira', 'picture', 'palace', 'house', 'digital', '4k', '2k', '3d', 'dolby', 'atmos', 'complex',
  'entertainment', 'leisure', 'ltd', 'limited', 'a', 'c', 'ac', 'and', 'of', 'in', 'new', 'old',
  'chitra', 'chithra', 'mandir', 'mandira', 'center', 'centre', 'deluxe', 'dts', 'bangalore', 'banglore',
  'bengaluru', 'mysore', 'mysuru',
]);

function nameTokens(name: string): string[] {
  return fold(name)
    .toLowerCase()
    .replace(/[^a-z0-9\u0c80-\u0cff]+/g, ' ')
    .split(' ')
    .filter((t) => t && !STOP_WORDS.has(t));
}

/** Loose phonetic key so spellings like Lakshmi/Laxmi or Shanthala/Shantala match. */
function phonetic(token: string): string {
  return token
    .replace(/x/g, 'ksh')
    .replace(/([bcdgjkpst])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1')
    .replace(/[aeiouy]+/g, 'a')
    .replace(/a$/, '');
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length]!;
}

const CHAINS = ['pvr', 'inox', 'cinepolis', 'miraj', 'gopalan', 'movietime', 'cinephile', 'kino'];

function chainOf(name: string): string | null {
  const flat = fold(name).toLowerCase().replace(/[^a-z]/g, '');
  const chain = CHAINS.find((c) => flat.includes(c)) ?? null;
  return chain === 'inox' ? 'pvr' : chain;
}

function similarNames(a: string, b: string): boolean {
  const ca = chainOf(a);
  const cb = chainOf(b);
  if (ca && cb) return ca === cb;
  const ta = nameTokens(a).map(phonetic).filter(Boolean);
  const tb = nameTokens(b).map(phonetic).filter(Boolean);
  if (!ta.length || !tb.length) return false;
  const ja = ta.join('');
  const jb = tb.join('');
  if (ja === jb || (Math.min(ja.length, jb.length) >= 4 && (ja.includes(jb) || jb.includes(ja)))) return true;
  return ta.some((x) =>
    tb.some((y) => x === y || (Math.min(x.length, y.length) >= 4 && editDistance(x, y) <= 1)),
  );
}

type Known = { name: string; lat: number | null; lon: number | null; city: string; address: string | null };

const MULTI_CHAIN_CITIES = new Set(['Mysuru', 'Mangaluru', 'Hubballi', 'Kalaburagi', 'Belagavi']);

const nameKey = (name: string) => nameTokens(name).map(phonetic).join('');

function isDuplicate(c: Candidate, city: string, known: Known[]): boolean {
  const chain = chainOf(c.name);
  return known.some((k) => {
    if (k.city === city) {
      if (c.address && k.address && c.address.toLowerCase() === k.address.toLowerCase()) return true;
      // Outside Bengaluru a town rarely has two theatres with the same name.
      if (city !== 'Bengaluru') {
        if (chain ? chain === chainOf(k.name) && !MULTI_CHAIN_CITIES.has(city) : nameKey(c.name) !== '' && nameKey(c.name) === nameKey(k.name)) {
          return true;
        }
      }
    }
    if (k.lat == null || k.lon == null) return k.city === city && similarNames(c.name, k.name);
    const d = distanceM(c, { lat: k.lat, lon: k.lon });
    if (!chain && d < 6000 && nameKey(c.name) !== '' && nameKey(c.name) === nameKey(k.name)) return true;
    if (d > 3000) return false;
    if (d < 60) return true;
    if (!similarNames(c.name, k.name)) return false;
    return d < (chain ? 1200 : 3000);
  });
}

function slugify(input: string): string {
  return (
    fold(input)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || 'theatre'
  );
}

function osmCandidates(elements: OsmElement[]): Candidate[] {
  const out: Candidate[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const raw = t['name:en'] || t.name || t['name:kn'];
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (!raw || lat == null || lon == null) continue;
    const name = cleanName(raw);
    if (/closed|demolished/i.test(raw) || /^(multiplex|cinema|theat(re|er))$/i.test(name) || DEFUNCT_CHAIN.test(name)) {
      continue;
    }
    out.push({
      source: 'osm',
      sourceId: String(e.id),
      name,
      address: cleanAddress(
        [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', '),
      ),
      locality: t['addr:city'] ?? null,
      operator: t.operator || t.brand || null,
      website: cleanWebsite(t.website || t['contact:website']),
      lat,
      lon,
    });
  }
  return out;
}

function placeCandidates(rows: PlaceRow[], source: 'overture' | 'foursquare'): Candidate[] {
  return rows
    .filter((r) => r.name && r.confidence >= 0.6 && r.operating_status !== 'permanently_closed')
    .sort((a, b) => b.confidence - a.confidence)
    .map((r) => ({
      source,
      sourceId: r.id.replace(/-/g, '').slice(0, 12),
      name: cleanName(r.name!),
      address: cleanAddress(r.address),
      locality: r.locality,
      operator: r.brand,
      website: cleanWebsite(r.website),
      lat: r.lat,
      lon: r.lon,
    }))
    .filter((c) => CINEMA_NAME.test(fold(c.name)) && !NOT_A_THEATRE.test(c.name) && !DEFUNCT_CHAIN.test(c.name));
}

async function main() {
  fs.mkdirSync(dataDir, { recursive: true });
  const [osm, districtEls, townEls] = [
    await overpass('osm.json', 'nwr["amenity"="cinema"](area.a);out center tags;'),
    await overpass('districts.json', 'rel(area.a)["boundary"="administrative"]["admin_level"="5"];out geom;'),
    await overpass('towns.json', 'node(area.a)["place"~"^(city|town)$"];out;'),
  ];
  const districts = districtEls.map(toDistrict);
  const towns = townEls
    .filter((t) => (t.tags?.['name:en'] || t.tags?.name) && t.lat != null && t.lon != null)
    .map((t) => ({
      name: canonicalCity((t.tags!['name:en'] || t.tags!.name)!),
      isCity: t.tags!.place === 'city',
      lat: t.lat!,
      lon: t.lon!,
    }));

  const cityFor = (c: Candidate, district: string): string => {
    if (district === 'Bengaluru Urban') return 'Bengaluru';
    const locality = c.locality ? canonicalCity(c.locality) : null;
    const ranked = towns.map((t) => ({ ...t, d: distanceM(c, t) })).sort((a, b) => a.d - b.d);
    const city = ranked.find((t) => t.isCity && t.d < 10_000);
    if (city) return city.name;
    const nearest = ranked[0];
    if (nearest && nearest.d < 5_000) return nearest.name;
    if (locality) {
      const key = phonetic(locality.toLowerCase());
      const match = ranked.find((t) => {
        const other = phonetic(t.name.toLowerCase());
        return t.d < 20_000 && (other === key || (key.length >= 4 && editDistance(other, key) <= 1));
      });
      return match?.name ?? locality;
    }
    return nearest?.name ?? district;
  };

  const candidates = [
    ...osmCandidates(osm),
    ...placeCandidates(readPlaces('overture.json'), 'overture'),
    ...placeCandidates(readPlaces('foursquare.json'), 'foursquare'),
  ];

  const [existing, cities] = await Promise.all([prisma.theatre.findMany(), prisma.city.findMany()]);
  const cityByName = new Map(cities.map((c) => [c.nameEn.toLowerCase(), c]));
  const known: Known[] = existing.map((t) => ({
    name: t.name,
    lat: t.latitude,
    lon: t.longitude,
    city: t.city,
    address: t.address,
  }));
  const slugs = new Set(existing.map((t) => t.slug));
  const knownIds = new Set(existing.map((t) => t.slug.split('-').pop()));

  const toCreate: Prisma.TheatreCreateManyInput[] = [];
  const added: Record<string, number> = {};

  for (const c of candidates) {
    if (knownIds.has(c.sourceId)) continue;
    const district = districtOf(c, districts);
    if (!district) continue;
    let city = cityFor(c, district);
    // Disambiguate a small town that shares its name with a major city elsewhere.
    if (city === 'Vijayapura' && district !== 'Vijayapura') {
      city = `${city} (${district})`;
    }
    // A listing named after a distant town has misplaced coordinates.
    const nameWords = new Set(fold(c.name).toLowerCase().split(/[^a-z]+/));
    const namedElsewhere = towns.some(
      (t) => t.name.length >= 6 && nameWords.has(t.name.toLowerCase()) && distanceM(c, t) > 50_000,
    );
    if (namedElsewhere) continue;
    if (isDuplicate(c, city, known)) continue;
    const slug = `${slugify(`${c.name} ${city}`)}-${c.sourceId}`;
    if (slugs.has(slug)) continue;
    slugs.add(slug);
    known.push({ name: c.name, lat: c.lat, lon: c.lon, city, address: c.address });
    added[c.source] = (added[c.source] ?? 0) + 1;
    toCreate.push({
      name: c.name,
      slug,
      city,
      cityId: cityByName.get(city.toLowerCase())?.id ?? null,
      district,
      state: 'Karnataka',
      address: c.address,
      latitude: c.lat,
      longitude: c.lon,
      operator: c.operator?.slice(0, 200) ?? null,
      website: c.website,
      status: 'ACTIVE',
    });
  }

  const districtFills = existing
    .filter((t) => !t.district && t.latitude != null && t.longitude != null)
    .map((t) => ({ id: t.id, district: districtOf({ lat: t.latitude!, lon: t.longitude! }, districts) }))
    .filter((t): t is { id: string; district: string } => t.district != null);

  fs.writeFileSync(path.join(dataDir, 'import-preview.json'), JSON.stringify(toCreate, null, 2));
  console.log(`Existing theatres: ${existing.length}`);
  console.log(`New theatres: ${toCreate.length}`, added);
  console.log(`Districts to fill on existing theatres: ${districtFills.length}`);

  if (!apply) {
    console.log(`Dry run. Preview written to ${path.join(dataDir, 'import-preview.json')}. Use --apply to save.`);
    return;
  }

  await prisma.theatre.createMany({ data: toCreate, skipDuplicates: true });
  const byDistrict = new Map<string, string[]>();
  for (const f of districtFills) byDistrict.set(f.district, [...(byDistrict.get(f.district) ?? []), f.id]);
  for (const [district, ids] of byDistrict) {
    await prisma.theatre.updateMany({ where: { id: { in: ids } }, data: { district } });
  }
  console.log(`Saved. Total theatres: ${await prisma.theatre.count()}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

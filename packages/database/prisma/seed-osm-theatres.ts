/**
 * Seed Karnataka cinema venues from OpenStreetMap (ODbL).
 * Venue directory only — does NOT include live showtimes / Running Today.
 *
 * Usage:
 *   pnpm --filter @chitrapata/database seed:cities   # ensure cities exist
 *   pnpm --filter @chitrapata/database seed:theatres
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

/** Approx bbox per seeded city: south, west, north, east */
const CITY_BBOXES: Record<string, [number, number, number, number]> = {
  bengaluru: [12.7, 77.3, 13.25, 77.85],
  mysuru: [12.2, 76.5, 12.45, 76.8],
  mangaluru: [12.8, 74.7, 13.1, 75.0],
  hubballi: [15.25, 75.0, 15.5, 75.3],
  dharwad: [15.4, 74.9, 15.55, 75.15],
  belagavi: [15.75, 74.4, 16.0, 74.65],
  shivamogga: [13.85, 75.5, 14.05, 75.7],
  tumakuru: [13.3, 77.05, 13.4, 77.2],
  davangere: [14.4, 75.85, 14.55, 76.05],
  ballari: [15.1, 76.85, 15.2, 76.98],
  kalaburagi: [17.3, 76.75, 17.42, 76.92],
  udupi: [13.3, 74.7, 13.4, 74.85],
  manipal: [13.34, 74.76, 13.39, 74.82],
  mandya: [12.5, 76.85, 12.6, 76.95],
  hassan: [13.0, 76.05, 13.12, 76.2],
  vijayapura: [16.78, 75.65, 16.9, 75.8],
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

type OsmCinema = {
  osmType: string;
  osmId: number;
  name: string;
  operator: string | null;
  website: string | null;
  address: string | null;
  lat: number | null;
  lon: number | null;
};

function slugify(input: string): string {
  return (
    input
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || `theatre-${Date.now()}`
  );
}

async function fetchCinemasInBbox(
  south: number,
  west: number,
  north: number,
  east: number,
): Promise<OsmCinema[]> {
  const q = `[out:json][timeout:45];
(
  node["amenity"="cinema"](${south},${west},${north},${east});
  way["amenity"="cinema"](${south},${west},${north},${east});
  relation["amenity"="cinema"](${south},${west},${north},${east});
);
out center tags;`;

  let lastErr: unknown;
  for (const url of OVERPASS_ENDPOINTS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 55_000);
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'ChitrapataCinemaIntelligence/0.1 (theatre directory; ODbL)',
          },
          body: 'data=' + encodeURIComponent(q),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          lastErr = new Error(`HTTP ${res.status}`);
          await new Promise((r) => setTimeout(r, 2000 * attempt));
          continue;
        }
        const json = (await res.json()) as {
          elements: {
            type: string;
            id: number;
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags?: Record<string, string>;
          }[];
        };

        return (json.elements ?? [])
          .map((e) => {
            const t = e.tags ?? {};
            const name = t.name || t['name:en'] || t['name:kn'] || null;
            if (!name) return null;
            const parts = [
              t['addr:housenumber'],
              t['addr:street'],
              t['addr:suburb'],
              t['addr:city'],
            ].filter(Boolean);
            return {
              osmType: e.type,
              osmId: e.id,
              name,
              operator: t.operator || t.brand || null,
              website: t.website || t['contact:website'] || null,
              address: parts.length ? parts.join(', ') : null,
              lat: e.lat ?? e.center?.lat ?? null,
              lon: e.lon ?? e.center?.lon ?? null,
            } satisfies OsmCinema;
          })
          .filter((x): x is OsmCinema => Boolean(x));
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 2500 * attempt));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function ensureUniqueSlug(base: string) {
  let slug = base;
  if (!(await prisma.theatre.findUnique({ where: { slug } }))) return slug;
  for (let i = 2; i < 50; i++) {
    const c = `${base}-${i}`;
    if (!(await prisma.theatre.findUnique({ where: { slug: c } }))) return c;
  }
  return `${base}-${Date.now()}`;
}

async function ensureOsmSource() {
  const name = 'OpenStreetMap';
  const existing = await prisma.source.findFirst({ where: { name } });
  if (existing) {
    return prisma.source.update({
      where: { id: existing.id },
      data: {
        url: 'https://www.openstreetmap.org',
        type: 'DISCOVERY_ONLY',
        priority: 5,
        reliabilityScore: 0.55,
        crawlAllowed: true,
        active: true,
        enabled: true,
        verified: true,
      },
    });
  }
  return prisma.source.create({
    data: {
      name,
      url: 'https://www.openstreetmap.org',
      type: 'DISCOVERY_ONLY',
      priority: 5,
      reliability: 0.55,
      reliabilityScore: 0.55,
      official: false,
      verified: true,
      crawlAllowed: true,
      active: true,
      enabled: true,
      language: 'en',
    },
  });
}

async function main() {
  await ensureOsmSource();

  const cities = await prisma.city.findMany({
    where: { state: 'Karnataka', active: true },
    orderBy: { sortOrder: 'asc' },
  });

  if (!cities.length) {
    console.error('No cities found. Run: pnpm --filter @chitrapata/database seed:cities');
    process.exit(1);
  }

  console.log('Seeding Karnataka theatres from OpenStreetMap (venue directory)…');
  console.log('(Not live showtimes — Running Today still needs a booking feed)\n');

  let created = 0;
  let updated = 0;
  let failedCities = 0;
  const seenOsm = new Set<string>();

  for (const city of cities) {
    const bbox = CITY_BBOXES[city.slug];
    if (!bbox) {
      console.log(`  · skip ${city.nameEn} — no bbox mapping`);
      continue;
    }

    try {
      const [south, west, north, east] = bbox;
      const cinemas = await fetchCinemasInBbox(south, west, north, east);
      console.log(`  ${city.nameEn}: ${cinemas.length} OSM cinemas`);

      for (const c of cinemas) {
        const osmKey = `${c.osmType}/${c.osmId}`;
        if (seenOsm.has(osmKey)) continue;
        seenOsm.add(osmKey);

        const baseSlug = slugify(`${c.name}-${city.slug}-${c.osmId}`);
        const existingByOsm = await prisma.theatre.findFirst({
          where: {
            OR: [
              { slug: baseSlug },
              {
                name: c.name,
                cityId: city.id,
                latitude: c.lat ?? undefined,
                longitude: c.lon ?? undefined,
              },
            ],
          },
        });

        const data = {
          name: c.name,
          city: city.nameEn,
          cityId: city.id,
          state: 'Karnataka',
          address: c.address,
          latitude: c.lat,
          longitude: c.lon,
          operator: c.operator,
          website: c.website,
          status: 'ACTIVE' as const,
        };

        if (existingByOsm) {
          await prisma.theatre.update({
            where: { id: existingByOsm.id },
            data,
          });
          updated += 1;
        } else {
          const slug = await ensureUniqueSlug(baseSlug);
          await prisma.theatre.create({
            data: { ...data, slug },
          });
          created += 1;
        }
      }

      await new Promise((r) => setTimeout(r, 4000));
    } catch (e) {
      failedCities += 1;
      console.error(
        `  ✗ ${city.nameEn}:`,
        e instanceof Error ? e.message : e,
      );
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  const total = await prisma.theatre.count({ where: { state: 'Karnataka' } });
  console.log(`\nDone. Created ${created}, updated ${updated}, city failures ${failedCities}.`);
  console.log(`Karnataka theatres in DB: ${total}`);
  console.log('Source: OpenStreetMap © ODbL — https://www.openstreetmap.org/copyright');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

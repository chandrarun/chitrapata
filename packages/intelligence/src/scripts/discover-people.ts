/**
 * Discover Kannada actors & actresses via Google News (+ optional CSE).
 * With --apply: resolve via TMDB and upsert Person + portrait, then optionally
 * hand off remaining portrait gaps to the database enrich agent.
 *
 *   pnpm --filter @chitrapata/intelligence discover:people
 *   pnpm --filter @chitrapata/intelligence discover:people -- --apply
 *   pnpm --filter @chitrapata/intelligence discover:people -- --apply --limit=30
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PersonProfession, PrismaClient } from '@prisma/client';
import {
  discoverKannadaPeopleFromGoogle,
  googlePeopleQueries,
  type DiscoveredPerson,
} from '../discovery/people.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../database/.env') });

const prisma = new PrismaClient();
const IMG = 'https://image.tmdb.org/t/p';

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!raw) return undefined;
  const n = Number(raw.split('=')[1]);
  return Number.isFinite(n) ? n : undefined;
}

function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

async function tmdbSearchPerson(query: string) {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) return null;
  const url = new URL('https://api.themoviedb.org/3/search/person');
  url.searchParams.set('api_key', key);
  url.searchParams.set('query', query);
  url.searchParams.set('include_adult', 'false');
  url.searchParams.set('language', 'en-US');
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = (await res.json()) as {
    results?: {
      id: number;
      name: string;
      profile_path: string | null;
      gender: number;
      known_for?: { original_language?: string; title?: string; original_title?: string }[];
    }[];
  };
  const results = json.results ?? [];
  if (!results.length) return null;
  const withKn = results.filter((p) =>
    (p.known_for ?? []).some(
      (k) =>
        k.original_language === 'kn' ||
        /kannada|sandalwood/i.test(`${k.title ?? ''} ${k.original_title ?? ''}`),
    ),
  );
  const pool = withKn.length ? withKn : results;
  const n = query.trim().toLowerCase();
  return pool.find((p) => p.name.toLowerCase() === n) ?? pool[0] ?? null;
}

async function uniqueSlug(base: string): Promise<string> {
  let slug = slugify(base) || `person-${Date.now()}`;
  let n = 0;
  while (await prisma.person.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${slugify(base)}-${n}`;
  }
  return slug;
}

function professionFor(c: DiscoveredPerson, gender: number): PersonProfession {
  if (c.roleHint === 'ACTRESS') return PersonProfession.ACTRESS;
  if (c.roleHint === 'ACTOR') return PersonProfession.ACTOR;
  return gender === 1 ? PersonProfession.ACTRESS : PersonProfession.ACTOR;
}

async function applyCandidate(c: DiscoveredPerson): Promise<'created' | 'updated' | 'skipped'> {
  const hit = await tmdbSearchPerson(c.name);
  if (!hit) return 'skipped';

  const portraitUrl = hit.profile_path ? `${IMG}/w500${hit.profile_path}` : null;
  const profession = professionFor(c, hit.gender);

  const byTmdb = await prisma.person.findUnique({ where: { tmdbId: hit.id } });
  const byName = byTmdb
    ? null
    : await prisma.person.findFirst({
        where: { nameEn: { equals: hit.name, mode: 'insensitive' } },
      });
  const existing = byTmdb ?? byName;

  if (existing) {
    await prisma.person.update({
      where: { id: existing.id },
      data: {
        ...(existing.tmdbId ? {} : { tmdbId: hit.id }),
        ...(portraitUrl && !existing.portraitUrl
          ? { portraitUrl, portraitSource: 'tmdb', portraitAt: new Date() }
          : {}),
        isDemo: false,
      },
    });
    await prisma.personRole.upsert({
      where: { personId_profession: { personId: existing.id, profession } },
      create: { personId: existing.id, profession, isPrimary: true },
      update: {},
    });
    return 'updated';
  }

  const slug = await uniqueSlug(hit.name);
  const person = await prisma.person.create({
    data: {
      slug,
      nameEn: hit.name,
      tmdbId: hit.id,
      portraitUrl: portraitUrl ?? undefined,
      portraitSource: portraitUrl ? 'tmdb' : undefined,
      portraitAt: portraitUrl ? new Date() : undefined,
      isDemo: false,
      featured: false,
      roles: { create: { profession, isPrimary: true } },
    },
  });
  void person;
  return 'created';
}

async function main() {
  const apply = argFlag('apply');
  const limit = argNum('limit');
  const hasCse = Boolean(process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim());
  const hasTmdb = Boolean(process.env.TMDB_API_KEY?.trim());

  console.log('People discovery — Kannada actors & actresses (Google)');
  console.log('Queries:', googlePeopleQueries().join(' | '));
  console.log(hasCse ? 'CSE: enabled' : 'CSE: off (News RSS only)');
  console.log(hasTmdb ? 'TMDB: enabled' : 'TMDB: off (apply needs TMDB)');
  console.log(apply ? 'Mode: apply (upsert Person)' : 'Mode: dry discovery');
  console.log('');

  const result = await discoverKannadaPeopleFromGoogle({ maxQueries: 7 });
  for (const err of result.errors) console.warn('!', err);

  let candidates = result.candidates;
  if (limit != null) candidates = candidates.slice(0, limit);

  const stats = { created: 0, updated: 0, skipped: 0 };

  for (const c of candidates) {
    console.log(`+ ${c.name} [${c.roleHint}] — ${c.sourceName}`);
    console.log(`  ${c.discoveryUrl}`);
    if (apply) {
      if (!hasTmdb) {
        console.warn('  ! skip apply — TMDB_API_KEY missing');
        stats.skipped += 1;
        continue;
      }
      try {
        const status = await applyCandidate(c);
        stats[status === 'skipped' ? 'skipped' : status] += 1;
        console.log(`  → ${status}`);
        await new Promise((r) => setTimeout(r, 200));
      } catch (e) {
        stats.skipped += 1;
        console.warn(`  ! ${e instanceof Error ? e.message.slice(0, 100) : e}`);
      }
    }
  }

  const report = {
    at: new Date().toISOString(),
    apply,
    sourcesChecked: result.sourcesChecked,
    queriesRun: result.queriesRun,
    candidateCount: candidates.length,
    stats: apply ? stats : undefined,
    candidates: candidates.map((c) => ({
      name: c.name,
      roleHint: c.roleHint,
      sourceName: c.sourceName,
      discoveryUrl: c.discoveryUrl,
    })),
  };
  const outPath = path.resolve(__dirname, '../../../../docs/people-discovery.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log(
    `\n${candidates.length} candidate(s) from ${result.sourcesChecked} source adapter(s).`,
  );
  if (apply) {
    console.log(`Applied: created=${stats.created} updated=${stats.updated} skipped=${stats.skipped}`);
    console.log('Next: pnpm --filter @chitrapata/database enrich:people -- --missing-only');
  }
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

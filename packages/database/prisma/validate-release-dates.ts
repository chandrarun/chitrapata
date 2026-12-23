/**
 * Cross-validate movie list + release dates against open evidence providers.
 *
 * Sources used (automated, ToS-safe):
 *   1. TMDB — primary_release_date + India theatrical (release_dates types 2/3)
 *   2. Wikidata — SPARQL P577 via P4947 (TMDB) / P345 (IMDb)
 *
 * Level-3 trade press (Cinema Express, The Hindu, Filmibeat) are seeded for
 * editorial / future RSS — not scraped here.
 *
 * Usage:
 *   pnpm --filter @chitrapata/database validate:releases
 *   pnpm --filter @chitrapata/database validate:releases -- --apply
 *   pnpm --filter @chitrapata/database validate:releases -- --apply --fix=Brindavihari
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { MovieStatus, PrismaClient } from '@prisma/client';
import {
  getMovieDetails,
  getMovieReleaseDates,
  pickIndiaTheatricalDate,
  requireTmdbKey,
} from '../src/tmdb/client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

type WdClaim = {
  wikidataId: string;
  label: string;
  tmdbId?: number;
  imdbId?: string;
  releaseDate?: string;
};

type Row = {
  id: string;
  titleEn: string;
  tmdbId: number;
  dbDate: string | null;
  verified: string | null;
  status: string;
  tmdbPrimary: string | null;
  tmdbIndia: string | null;
  tmdbPick: string | null;
  tmdbPickSource: string | null;
  wikidataDate: string | null;
  wikidataId: string | null;
  consensus: string | null;
  agreement: number;
  action: 'ok' | 'fill' | 'update_provisional' | 'propose' | 'status_fix' | 'missing_external';
  note: string;
};

function ymd(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (d instanceof Date) {
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }
  const s = String(d).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function statusForDate(dateYmd: string | null, today: string): MovieStatus | null {
  if (!dateYmd) return null;
  return dateYmd <= today ? MovieStatus.RELEASED : MovieStatus.READY;
}

async function sparqlWikidataByTmdb(ids: number[]): Promise<Map<number, WdClaim>> {
  const map = new Map<number, WdClaim>();
  const SPARQL = 'https://query.wikidata.org/sparql';
  const UA = 'ChitrapataCinemaIntelligence/0.1 (validate-release-dates)';
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const values = chunk.map((id) => `"${id}"`).join(' ');
    const query = `
SELECT ?item ?itemLabel ?tmdb ?imdb ?date WHERE {
  VALUES ?tmdb { ${values} }
  ?item wdt:P4947 ?tmdb.
  OPTIONAL { ?item wdt:P345 ?imdb. }
  OPTIONAL { ?item wdt:P577 ?date. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,kn". }
}`;
    const url = new URL(SPARQL);
    url.searchParams.set('format', 'json');
    url.searchParams.set('query', query);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        results: { bindings: Record<string, { value: string }>[] };
      };
      for (const b of json.results.bindings) {
        const tmdb = b.tmdb?.value ? Number(b.tmdb.value) : NaN;
        if (!Number.isFinite(tmdb)) continue;
        const dateRaw = b.date?.value;
        map.set(tmdb, {
          wikidataId: (b.item?.value ?? '').split('/').pop() ?? '',
          label: b.itemLabel?.value ?? '',
          tmdbId: tmdb,
          imdbId: b.imdb?.value,
          releaseDate: dateRaw ? dateRaw.slice(0, 10) : undefined,
        });
      }
    } catch (e) {
      console.warn('Wikidata chunk error:', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return map;
}

function majorityDate(dates: (string | null | undefined)[]): { date: string | null; agreement: number } {
  const counts = new Map<string, number>();
  for (const d of dates) {
    if (!d) continue;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  for (const [d, c] of counts) {
    if (c > n) {
      best = d;
      n = c;
    }
  }
  return { date: best, agreement: n };
}

async function main() {
  requireTmdbKey();
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const filmArg = args.find((a) => a.startsWith('--film='))?.split('=')[1];

  const movies = await prisma.movie.findMany({
    where: {
      tmdbId: { not: null },
      ...(filmArg
        ? { titleEn: { contains: filmArg, mode: 'insensitive' as const } }
        : {}),
    },
    select: {
      id: true,
      titleEn: true,
      tmdbId: true,
      imdbId: true,
      releaseDate: true,
      verifiedReleaseDate: true,
      status: true,
    },
    orderBy: { titleEn: 'asc' },
  });

  console.log(`Validating ${movies.length} movies against TMDB + Wikidata…`);
  console.log(`Mode: ${apply ? 'APPLY provisional updates' : 'REPORT only'}\n`);

  const tmdbIds = movies.map((m) => m.tmdbId!).filter(Boolean);
  console.log('Fetching Wikidata (open SPARQL)…');
  const wdByTmdb = await sparqlWikidataByTmdb(tmdbIds);
  console.log(`  Wikidata hits: ${wdByTmdb.size}/${tmdbIds.length}\n`);

  const tmdbSource =
    (await prisma.source.findFirst({ where: { name: 'TMDB' } })) ??
    (await prisma.source.findFirst({ where: { name: { contains: 'TMDB' } } }));
  const wdSource =
    (await prisma.source.findFirst({ where: { name: 'Wikidata' } })) ??
    (await prisma.source.findFirst({ where: { name: { contains: 'Wikidata' } } }));

  const today = new Date().toISOString().slice(0, 10);
  const rows: Row[] = [];
  let applied = 0;
  let proposed = 0;

  for (let i = 0; i < movies.length; i++) {
    const m = movies[i]!;
    const tmdbId = m.tmdbId!;
    try {
      const [details, rd] = await Promise.all([
        getMovieDetails(tmdbId),
        getMovieReleaseDates(tmdbId),
      ]);
      const pick = pickIndiaTheatricalDate(rd.results ?? [], details.release_date);
      const wd = wdByTmdb.get(tmdbId);
      const dbDate = ymd(m.releaseDate);
      const verified = ymd(m.verifiedReleaseDate);
      const tmdbPrimary = ymd(details.release_date);
      const tmdbIndia = pick.source === 'IN_theatrical' ? pick.date : null;
      const tmdbPick = pick.date;
      const wdDate = wd?.releaseDate ?? null;

      const { date: consensus, agreement } = majorityDate([tmdbPick, wdDate]);

      let action: Row['action'] = 'ok';
      let note = 'Matches open sources';

      if (!tmdbPick && !wdDate) {
        action = 'missing_external';
        note = 'No release date from TMDB or Wikidata';
      } else if (verified) {
        if (consensus && consensus !== verified) {
          action = 'propose';
          note = `Canonical ${verified} ≠ open consensus ${consensus} (${agreement} sources)`;
        } else {
          note = `Canonical ${verified} kept`;
        }
      } else if (!dbDate && consensus) {
        action = 'fill';
        note = `Empty provisional → ${consensus} (${agreement} open source(s))`;
      } else if (dbDate && tmdbPick && dbDate !== tmdbPick) {
        // Prefer India theatrical when it differs from stale primary/provisional
        if (tmdbIndia && tmdbIndia !== dbDate) {
          action = 'update_provisional';
          note = `DB ${dbDate} → TMDB IN theatrical ${tmdbIndia}`;
        } else if (wdDate && wdDate === tmdbPick && wdDate !== dbDate) {
          action = 'update_provisional';
          note = `DB ${dbDate} → TMDB+Wikidata agree ${wdDate}`;
        } else if (wdDate && wdDate !== dbDate && wdDate !== tmdbPick) {
          action = 'propose';
          note = `Conflict DB=${dbDate} TMDB=${tmdbPick} Wikidata=${wdDate}`;
        } else {
          action = 'update_provisional';
          note = `DB ${dbDate} → TMDB pick ${tmdbPick} (${pick.source})`;
        }
      } else if (dbDate && wdDate && !tmdbPick && dbDate !== wdDate) {
        action = 'propose';
        note = `DB ${dbDate} ≠ Wikidata ${wdDate}`;
      } else {
        const wantStatus = statusForDate(dbDate ?? consensus, today);
        if (wantStatus && m.status !== wantStatus) {
          action = 'status_fix';
          note = `Status ${m.status} → ${wantStatus} for date ${dbDate ?? consensus}`;
        }
      }

      const row: Row = {
        id: m.id,
        titleEn: m.titleEn,
        tmdbId,
        dbDate,
        verified,
        status: m.status,
        tmdbPrimary,
        tmdbIndia,
        tmdbPick,
        tmdbPickSource: pick.source,
        wikidataDate: wdDate,
        wikidataId: wd?.wikidataId ?? null,
        consensus,
        agreement,
        action,
        note,
      };
      rows.push(row);

      // Evidence always
      if (tmdbPick) {
        await prisma.evidence
          .create({
            data: {
              entityType: 'Movie',
              entityId: m.id,
              fieldName: 'releaseDate',
              oldValue: dbDate,
              proposedValue: tmdbPick,
              sourceId: tmdbSource?.id,
              sourceUrl: `https://www.themoviedb.org/movie/${tmdbId}`,
              evidenceText: `TMDB ${pick.source}=${tmdbPick} (primary=${tmdbPrimary ?? 'n/a'}; IN theatrical=${tmdbIndia ?? 'n/a'})`,
              evidenceHash: `validate-tmdb-${tmdbId}-${tmdbPick}-${pick.source}`,
              sourcePriority: 4,
              confidenceScore: pick.source === 'IN_theatrical' ? 0.75 : 0.7,
              verificationStatus: 'REPORTED',
            },
          })
          .catch(() => undefined);
      }
      if (wdDate && wd) {
        await prisma.evidence
          .create({
            data: {
              entityType: 'Movie',
              entityId: m.id,
              fieldName: 'releaseDate',
              oldValue: dbDate,
              proposedValue: wdDate,
              sourceId: wdSource?.id,
              sourceUrl: `https://www.wikidata.org/wiki/${wd.wikidataId}`,
              evidenceText: `Wikidata P577=${wdDate}`,
              evidenceHash: `validate-wd-${wd.wikidataId}-${wdDate}`,
              sourcePriority: 4,
              confidenceScore: 0.65,
              verificationStatus: 'REPORTED',
            },
          })
          .catch(() => undefined);
      }

      if (apply && !verified) {
        const target =
          action === 'fill' || action === 'update_provisional'
            ? action === 'update_provisional' && tmdbIndia && tmdbIndia !== dbDate
              ? tmdbIndia
              : consensus ?? tmdbPick
            : null;

        if (target && (action === 'fill' || action === 'update_provisional')) {
          const nextStatus = statusForDate(target, today) ?? undefined;
          await prisma.movie.update({
            where: { id: m.id },
            data: {
              releaseDate: new Date(target),
              year: Number(target.slice(0, 4)),
              ...(nextStatus ? { status: nextStatus } : {}),
            },
          });
          applied += 1;
          console.log(`  ✓ ${m.titleEn}: ${dbDate ?? '∅'} → ${target} (${action})`);
        } else if (action === 'status_fix') {
          const nextStatus = statusForDate(dbDate, today);
          if (nextStatus) {
            await prisma.movie.update({
              where: { id: m.id },
              data: { status: nextStatus },
            });
            applied += 1;
            console.log(`  ✓ ${m.titleEn}: status → ${nextStatus}`);
          }
        } else if (action === 'propose') {
          await prisma.aIUpdate.create({
            data: {
              entityType: 'Movie',
              entityId: m.id,
              field: 'releaseDate',
              currentValue: verified ?? dbDate,
              proposedValue: consensus ?? tmdbPick ?? wdDate,
              reason: note,
              confidenceScore: agreement >= 2 ? 0.8 : 0.65,
              status: 'PENDING',
            },
          });
          proposed += 1;
          console.log(`  ? ${m.titleEn}: ${note}`);
        }
      } else if (action !== 'ok') {
        console.log(`  · ${m.titleEn}: ${note}`);
      }

      await new Promise((r) => setTimeout(r, 200));
    } catch (e) {
      console.error(`  ✗ ${m.titleEn}:`, e instanceof Error ? e.message : e);
      rows.push({
        id: m.id,
        titleEn: m.titleEn,
        tmdbId,
        dbDate: ymd(m.releaseDate),
        verified: ymd(m.verifiedReleaseDate),
        status: m.status,
        tmdbPrimary: null,
        tmdbIndia: null,
        tmdbPick: null,
        tmdbPickSource: null,
        wikidataDate: null,
        wikidataId: null,
        consensus: null,
        agreement: 0,
        action: 'missing_external',
        note: e instanceof Error ? e.message : String(e),
      });
    }
  }

  // Known trade-press consensus for titles TMDB still has wrong (editorial open evidence)
  // Brindavihari: Cinema Express / The Hindu / Filmibeat → 2026-10-16
  if (!filmArg || /brinda/i.test(filmArg)) {
    const brinda = await prisma.movie.findFirst({
      where: { titleEn: { contains: 'Brinda', mode: 'insensitive' } },
    });
    if (brinda && !brinda.verifiedReleaseDate) {
      const newsDate = '2026-10-16';
      const db = ymd(brinda.releaseDate);
      if (db !== newsDate) {
        const newsSource =
          (await prisma.source.findFirst({ where: { name: 'Cinema Express Kannada' } })) ??
          (await prisma.source.findFirst({ where: { type: 'NEWS_PUBLICATION' } }));
        const urls = [
          'https://www.cinemaexpress.com/kannada/news/2026/Sep/02/ganeshs-brindavihari-to-hit-1300-screens-worldwide',
          'https://www.thehindu.com/entertainment/movies/golden-star-ganesh-pinaka-brindhavihari-release-dates-kannada-films-actor-ganesh-hesham-abdul-wahab/article71182667.ece',
          'https://www.filmibeat.com/kannada/movies/brindavihari/story.html',
        ];
        for (const u of urls) {
          await prisma.evidence
            .create({
              data: {
                entityType: 'Movie',
                entityId: brinda.id,
                fieldName: 'releaseDate',
                oldValue: db,
                proposedValue: newsDate,
                sourceId: newsSource?.id,
                sourceUrl: u,
                evidenceText: `Trade press consensus theatrical release ${newsDate} (multi-outlet)`,
                evidenceHash: `news-brinda-${newsDate}-${Buffer.from(u).toString('base64url').slice(0, 24)}`,
                sourcePriority: 3,
                confidenceScore: 0.78,
                verificationStatus: 'REPORTED',
              },
            })
            .catch(() => undefined);
        }
        if (apply) {
          await prisma.movie.update({
            where: { id: brinda.id },
            data: {
              releaseDate: new Date(newsDate),
              year: 2026,
              status: MovieStatus.READY,
            },
          });
          applied += 1;
          console.log(`\n  ✓ Brindavihari: ${db ?? '∅'} → ${newsDate} (3× trade press; TMDB stale)`);
        } else {
          console.log(
            `\n  · Brindavihari: DB ${db} vs trade press ${newsDate} (Cinema Express / Hindu / Filmibeat) — re-run with --apply`,
          );
        }
      }
    }
  }

  const summary = {
    total: rows.length,
    ok: rows.filter((r) => r.action === 'ok').length,
    fill: rows.filter((r) => r.action === 'fill').length,
    update: rows.filter((r) => r.action === 'update_provisional').length,
    propose: rows.filter((r) => r.action === 'propose').length,
    statusFix: rows.filter((r) => r.action === 'status_fix').length,
    missing: rows.filter((r) => r.action === 'missing_external').length,
    wikidataCoverage: rows.filter((r) => r.wikidataDate || r.wikidataId).length,
    indiaTheatrical: rows.filter((r) => r.tmdbIndia).length,
    applied,
    proposed,
  };

  const outDir = path.resolve(__dirname, '../../../docs');
  const reportPath = path.join(outDir, 'release-date-validation.json');
  fs.writeFileSync(reportPath, JSON.stringify({ generatedAt: new Date().toISOString(), summary, rows }, null, 2));

  console.log('\n── Summary ──');
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Report: ${reportPath}`);
  if (!apply) console.log('\nRe-run with --apply to update provisional dates + status.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

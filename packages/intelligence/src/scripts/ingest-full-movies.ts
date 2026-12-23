/**
 * Run the Chitrapata Full Movie Agent once.
 *
 *   pnpm --filter @chitrapata/intelligence ingest:full-movies
 *   pnpm --filter @chitrapata/intelligence ingest:full-movies -- --dry-run --limit=5
 *   pnpm --filter @chitrapata/intelligence ingest:full-movies -- --missing-only --limit=20
 *   pnpm --filter @chitrapata/intelligence ingest:full-movies -- --year=2018 --limit=10
 *
 * Auth: YOUTUBE_API_KEY or GOOGLE_CSE_API_KEY (+ GOOGLE_CSE_CX for CSE fallback).
 * Writes PENDING FULL_MOVIE Video rows only — never auto-approves.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { runFullMovieAgent } from '../agent/fullMovieRunner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../database/.env') });

const prisma = new PrismaClient();

function argFlag(name: string) {
  return process.argv.includes(`--${name}`);
}
function argNum(name: string): number | undefined {
  const raw = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!raw) return undefined;
  const n = Number(raw.split('=')[1]);
  return Number.isFinite(n) ? n : undefined;
}

async function main() {
  const dryRun = argFlag('dry-run');
  const missingOnly = argFlag('missing-only') || !argFlag('refresh');
  const limit = argNum('limit');
  const year = argNum('year');

  console.log('Chitrapata (C2A) → Full Movie Agent');
  console.log('Pipeline: select → search YouTube → score → update PENDING Video');
  console.log(
    `Mode: ${dryRun ? 'dry-run' : 'apply'} | ${missingOnly ? 'missing-only' : 'refresh'}${limit != null ? ` | limit=${limit}` : ''}${year != null ? ` | year=${year}` : ''}`,
  );
  console.log('');

  const { stats, sampleHits, sampleMissing, missingOnly: resolvedMissing } = await runFullMovieAgent(
    prisma,
    { dryRun, missingOnly, limit, year },
  );

  for (const err of stats.errors) console.warn('!', err);

  const report = {
    at: new Date().toISOString(),
    source: 'full_movie_agent',
    dryRun,
    missingOnly: resolvedMissing,
    year: year ?? null,
    processed: stats.found + stats.missing + stats.failed,
    found: stats.found,
    missing: stats.missing,
    failed: stats.failed,
    written: stats.written,
    skippedRejected: stats.skippedRejected,
    skippedExisting: stats.skippedExisting,
    stoppedForQuota: stats.stoppedForQuota,
    sampleHits: sampleHits.slice(0, 40),
    sampleMissing: sampleMissing.slice(0, 50),
  };

  const outPath = path.resolve(__dirname, '../../../../docs/youtube-full-movie-agent.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n── Summary ──');
  console.log(
    `Found: ${stats.found} | no hit: ${stats.missing} | failed: ${stats.failed} | written: ${stats.written} | skipped rejected: ${stats.skippedRejected} | skipped existing: ${stats.skippedExisting}`,
  );
  if (stats.stoppedForQuota) console.log('Stopped early: daily YouTube API quota.');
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

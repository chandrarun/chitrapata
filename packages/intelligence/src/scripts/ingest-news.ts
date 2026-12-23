/**
 * Run the Chitrapata News Agent once.
 *
 *   pnpm --filter @chitrapata/intelligence ingest:news
 *   pnpm --filter @chitrapata/intelligence ingest:news -- --dry-run
 *   pnpm --filter @chitrapata/intelligence ingest:news -- --limit=20
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { runNewsAgent } from '../agent/newsRunner.js';
import { defaultNewsFeedSources } from '../discovery/news.js';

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
  const limit = argNum('limit');

  console.log('Chitrapata (C2A) → News Agent');
  console.log('Pipeline: collect → fetch → extract → identify → dedupe → verify → save');
  console.log(`Store: PostgreSQL NewsArticle (${dryRun ? 'dry-run' : 'apply'})`);
  console.log('Sources:', defaultNewsFeedSources().map((s) => s.id).join(', '));
  console.log('');

  const { stats, sample } = await runNewsAgent(prisma, { dryRun, limit });

  for (const row of sample) {
    console.log(`  [${row.action}] ${row.title.slice(0, 100)}`);
  }
  for (const err of stats.errors) console.warn('!', err);

  console.log('\n── Summary ──');
  console.log(JSON.stringify(stats, null, 2));

  const outPath = path.resolve(__dirname, '../../../../docs/news-agent-run.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify({ at: new Date().toISOString(), dryRun, limit, stats, sample }, null, 2),
    'utf8',
  );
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

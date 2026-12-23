/**
 * Dry-run audit of suspicious PENDING_REVIEW movie titles.
 *
 *   pnpm --filter @chitrapata/intelligence audit:pending-titles
 *   pnpm --filter @chitrapata/intelligence audit:pending-titles -- --take 100
 *   pnpm --filter @chitrapata/intelligence audit:pending-titles -- --apply-relink
 *
 * --apply-relink only re-links news to a better match; never deletes movies.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { auditPendingMovieTitles } from '../agent/pendingTitleAudit.js';

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx < 0) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const take = Number(argValue('--take') ?? '100');
  const dryRun = !flag('--apply-relink');
  const prisma = new PrismaClient();
  try {
    const result = await auditPendingMovieTitles(prisma, {
      take: Number.isFinite(take) ? take : 100,
      dryRun,
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

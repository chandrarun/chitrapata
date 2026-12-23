/**
 * Bounded historical catalogue backfill for news rows with movieId null.
 *
 * Usage:
 *   pnpm --filter @chitrapata/intelligence backfill:catalogue
 *   pnpm --filter @chitrapata/intelligence backfill:catalogue -- --take 50 --dry-run
 *   pnpm --filter @chitrapata/intelligence backfill:catalogue -- --before 2026-10-01T00:00:00.000Z
 *
 * Does not block the recurring News Agent. Default: no notification spam.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { backfillCatalogueFromNews } from '../agent/catalogueEnrichment.js';

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function argValue(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx < 0) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const take = Number(argValue('--take') ?? '50');
  const before = argValue('--before') ?? null;
  const dryRun = flag('--dry-run');
  const emitNotifications = flag('--emit-notifications');

  const prisma = new PrismaClient();
  try {
    const result = await backfillCatalogueFromNews(prisma, {
      take: Number.isFinite(take) ? take : 50,
      before,
      dryRun,
      emitNotifications,
    });
    console.log(JSON.stringify(result, null, 2));
    if (result.nextBefore) {
      console.log(
        `\nResume with: --before ${result.nextBefore} --take ${Number.isFinite(take) ? take : 50}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

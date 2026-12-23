/**
 * Dry-run inventory of FilmmakingVideo rows that look scrape-originated.
 * Does NOT delete or mutate. Preserve legitimate tutorial records.
 *
 * Usage (from repo root, with DATABASE_URL):
 *   pnpm exec tsx scripts/audit-filmmaking-scrape-origin.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const scrapeLike = await prisma.filmmakingVideo.findMany({
    where: {
      OR: [
        { classificationReason: { contains: 'scrape', mode: 'insensitive' } },
        { classificationReason: { contains: 'browser', mode: 'insensitive' } },
        {
          evidence: {
            some: {
              OR: [
                { evidenceText: { contains: 'scrape', mode: 'insensitive' } },
                { evidenceType: { contains: 'SCRAPE', mode: 'insensitive' } },
              ],
            },
          },
        },
      ],
    },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      externalVideoId: true,
      videoUrl: true,
      classificationReason: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const byStatus = await prisma.filmmakingVideo.groupBy({
    by: ['status'],
    _count: true,
  });

  const report = {
    dryRun: true,
    generatedAt: new Date().toISOString(),
    note: 'No rows deleted. Review scrape-like origins; archive via admin removal-request if needed.',
    totalsByStatus: byStatus,
    scrapeLikeCount: scrapeLike.length,
    scrapeLikeSample: scrapeLike.slice(0, 50),
  };

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

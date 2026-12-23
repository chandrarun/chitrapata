import type { PrismaClient } from '@prisma/client';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export async function buildMonthlyReport(
  prisma: PrismaClient,
  stats: {
    runId: string;
    targetYear: number;
    targetMonth: number;
    moviesCreated: number;
    moviesUpdated: number;
    changesDetected: number;
    conflictsDetected: number;
    updatesProposed: number;
    candidatesFound: number;
  },
) {
  const periodLabel = `${MONTH_NAMES[stats.targetMonth - 1]} ${stats.targetYear}`;

  const releaseDateChanges = await prisma.changeRecord.count({
    where: { agentRunId: stats.runId, field: 'releaseDate' },
  });
  const statusChanges = await prisma.changeRecord.count({
    where: {
      agentRunId: stats.runId,
      field: { in: ['status', 'productionStatus'] },
    },
  });
  const pendingReview = await prisma.aIUpdate.count({
    where: { agentRunId: stats.runId, status: 'PENDING' },
  });
  const newSources = await prisma.source.count({
    where: {
      createdAt: { gte: new Date(Date.now() - 1000 * 60 * 60 * 24) },
      type: {
        in: [
          'OFFICIAL_PRODUCTION',
          'OFFICIAL_MOVIE',
          'OFFICIAL_DISTRIBUTOR',
          'OFFICIAL_PERSON',
          'OFFICIAL_SOCIAL',
        ],
      },
    },
  });

  const newMovies = await prisma.movie.findMany({
    where: {
      createdAt: { gte: new Date(Date.now() - 1000 * 60 * 60) },
      isDemo: false,
    },
    select: { id: true, slug: true, titleEn: true },
    take: 50,
  });

  const json = {
    title: 'Chitrapata Monthly Cinema Intelligence Report',
    period: periodLabel,
    targetYear: stats.targetYear,
    targetMonth: stats.targetMonth,
    newKannadaFilms: stats.moviesCreated,
    updatedFilms: stats.moviesUpdated,
    releaseDateChanges,
    productionStatusChanges: statusChanges,
    newCastCrew: 0,
    newOfficialSources: newSources,
    conflicts: stats.conflictsDetected,
    pendingEditorialReview: pendingReview,
    candidatesFound: stats.candidatesFound,
    movies: newMovies.map((m) => ({
      id: m.id,
      slug: m.slug,
      title: m.titleEn,
      path: `/movies/${m.slug}`,
    })),
  };

  const markdown = `# Chitrapata Monthly Cinema Intelligence Report

**Period:** ${periodLabel}

| Metric | Count |
|--------|------:|
| New Kannada Films | ${stats.moviesCreated} |
| Updated Films | ${stats.moviesUpdated} |
| Release Date Changes | ${releaseDateChanges} |
| Production Status Changes | ${statusChanges} |
| New Official Sources | ${newSources} |
| Conflicts | ${stats.conflictsDetected} |
| Pending Editorial Review | ${pendingReview} |
| Candidates Discovered | ${stats.candidatesFound} |

## Affected movies

${newMovies.map((m) => `- [${m.titleEn}](/movies/${m.slug})`).join('\n') || '_None created this run_'}
`;

  return { json, markdown };
}

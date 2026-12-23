import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient, SourceType } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

/** Idempotent upsert of intelligence source registry (does not wipe movies). */
async function main() {
  console.log('Upserting Chitrapata Cinema Intelligence sources…');

  const sources: {
    name: string;
    url?: string;
    type: SourceType;
    priority: number;
    score: number;
    official: boolean;
    verified: boolean;
  }[] = [
    { name: 'TMDB', url: 'https://www.themoviedb.org', type: SourceType.STRUCTURED_DATABASE, priority: 4, score: 0.7, official: false, verified: true },
    { name: 'IMDb', url: 'https://www.imdb.com', type: SourceType.STRUCTURED_DATABASE, priority: 4, score: 0.7, official: false, verified: true },
    { name: 'Wikidata', url: 'https://www.wikidata.org', type: SourceType.STRUCTURED_DATABASE, priority: 4, score: 0.65, official: false, verified: true },
    { name: 'Karnataka Film Chamber of Commerce', type: SourceType.KFCC, priority: 2, score: 0.95, official: true, verified: true },
    { name: 'Karnataka Chalanachitra Academy', type: SourceType.KARNATAKA_CHALANACHITRA_ACADEMY, priority: 2, score: 0.95, official: true, verified: true },
    { name: 'BIFFES', type: SourceType.BIFFES, priority: 2, score: 0.95, official: true, verified: true },
    { name: 'CBFC', url: 'https://www.cbfcindia.gov.in', type: SourceType.CBFC, priority: 2, score: 0.98, official: true, verified: true },
    { name: 'Chitraloka', url: 'https://www.chitraloka.com', type: SourceType.NEWS_PUBLICATION, priority: 3, score: 0.75, official: false, verified: true },
    { name: 'Cinema Express Kannada', type: SourceType.NEWS_PUBLICATION, priority: 3, score: 0.75, official: false, verified: true },
    { name: 'Filmibeat Kannada', type: SourceType.NEWS_PUBLICATION, priority: 3, score: 0.75, official: false, verified: true },
    {
      name: 'Times of India Kannada',
      url: 'https://timesofindia.indiatimes.com/entertainment/latest-new-movies/kannada-movies',
      type: SourceType.NEWS_PUBLICATION,
      priority: 3,
      score: 0.75,
      official: false,
      verified: true,
    },
    { name: 'KannadaScreens', type: SourceType.NEWS_PUBLICATION, priority: 3, score: 0.7, official: false, verified: false },
  ];

  for (const s of sources) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      await prisma.source.update({
        where: { id: existing.id },
        data: {
          url: s.url,
          type: s.type,
          priority: s.priority,
          reliability: s.score,
          reliabilityScore: s.score,
          official: s.official,
          verified: s.verified,
          active: true,
          enabled: true,
          crawlAllowed:
            s.type === SourceType.STRUCTURED_DATABASE ||
            s.name === 'Times of India Kannada',
        },
      });
    } else {
      const created = await prisma.source.create({
        data: {
          name: s.name,
          url: s.url,
          type: s.type,
          priority: s.priority,
          reliability: s.score,
          reliabilityScore: s.score,
          official: s.official,
          verified: s.verified,
          active: true,
          enabled: true,
          crawlAllowed:
            s.type === SourceType.STRUCTURED_DATABASE ||
            s.name === 'Times of India Kannada',
        },
      });
      await prisma.sourceRateLimit.create({
        data: { sourceId: created.id },
      });
    }
  }

  await prisma.intelligenceConfig.upsert({
    where: { key: 'monthly_schedule' },
    create: {
      key: 'monthly_schedule',
      value: { freq: 'MONTHLY', dayOfMonth: 1, hourUtc: 3, runType: 'MONTHLY_FILM_INTELLIGENCE_RUN' },
    },
    update: {},
  });

  console.log(`Ready: ${sources.length} sources`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

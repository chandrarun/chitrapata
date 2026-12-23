import type { PrismaClient, SourceType } from '@prisma/client';

type SourceSeed = {
  name: string;
  url?: string;
  type: SourceType;
  priority: number;
  reliabilityScore: number;
  official: boolean;
  verified: boolean;
  language?: string;
  crawlAllowed?: boolean;
};

const INTELLIGENCE_SOURCES: SourceSeed[] = [
  {
    name: 'TMDB',
    url: 'https://www.themoviedb.org',
    type: 'STRUCTURED_DATABASE',
    priority: 4,
    reliabilityScore: 0.7,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'IMDb',
    url: 'https://www.imdb.com',
    type: 'STRUCTURED_DATABASE',
    priority: 4,
    reliabilityScore: 0.7,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'Wikidata',
    url: 'https://www.wikidata.org',
    type: 'STRUCTURED_DATABASE',
    priority: 4,
    reliabilityScore: 0.65,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'Google News',
    url: 'https://news.google.com',
    type: 'DISCOVERY_ONLY',
    priority: 5,
    reliabilityScore: 0.45,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'Google',
    url: 'https://developers.google.com/custom-search',
    type: 'DISCOVERY_ONLY',
    priority: 5,
    reliabilityScore: 0.4,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'Karnataka Film Chamber of Commerce',
    url: 'https://karnatakafilmchamber.com',
    type: 'KFCC',
    priority: 2,
    reliabilityScore: 0.95,
    official: true,
    verified: true,
    language: 'en',
  },
  {
    name: 'Karnataka Chalanachitra Academy',
    type: 'KARNATAKA_CHALANACHITRA_ACADEMY',
    priority: 2,
    reliabilityScore: 0.95,
    official: true,
    verified: true,
    language: 'kn',
  },
  {
    name: 'BIFFES',
    type: 'BIFFES',
    priority: 2,
    reliabilityScore: 0.95,
    official: true,
    verified: true,
    language: 'en',
  },
  {
    name: 'CBFC',
    url: 'https://www.cbfcindia.gov.in',
    type: 'CBFC',
    priority: 2,
    reliabilityScore: 0.98,
    official: true,
    verified: true,
    language: 'en',
  },
  {
    name: 'Chitraloka',
    url: 'https://www.chitraloka.com',
    type: 'NEWS_PUBLICATION',
    priority: 3,
    reliabilityScore: 0.75,
    official: false,
    verified: true,
    language: 'kn',
  },
  {
    name: 'Cinema Express Kannada',
    url: 'https://www.cinemaexpress.com',
    type: 'NEWS_PUBLICATION',
    priority: 3,
    reliabilityScore: 0.75,
    official: false,
    verified: true,
    language: 'en',
  },
  {
    name: 'Filmibeat Kannada',
    url: 'https://www.filmibeat.com/kannada/',
    type: 'NEWS_PUBLICATION',
    priority: 3,
    reliabilityScore: 0.75,
    official: false,
    verified: true,
    language: 'kn',
  },
  {
    name: 'Times of India Kannada',
    url: 'https://timesofindia.indiatimes.com/entertainment/latest-new-movies/kannada-movies',
    type: 'NEWS_PUBLICATION',
    priority: 3,
    reliabilityScore: 0.75,
    official: false,
    verified: true,
    language: 'en',
    crawlAllowed: true,
  },
  {
    name: 'KannadaScreens',
    type: 'NEWS_PUBLICATION',
    priority: 3,
    reliabilityScore: 0.7,
    official: false,
    verified: false,
    language: 'en',
  },
];

/** Seed / upsert the configurable source registry for the intelligence agent. */
export async function seedIntelligenceSources(prisma: PrismaClient) {
  for (const s of INTELLIGENCE_SOURCES) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      await prisma.source.update({
        where: { id: existing.id },
        data: {
          url: s.url,
          type: s.type,
          priority: s.priority,
          reliability: s.reliabilityScore,
          reliabilityScore: s.reliabilityScore,
          official: s.official,
          verified: s.verified,
          language: s.language,
          active: true,
          enabled: true,
          crawlAllowed: s.crawlAllowed ?? false,
        },
      });
    } else {
      const created = await prisma.source.create({
        data: {
          name: s.name,
          url: s.url,
          type: s.type,
          priority: s.priority,
          reliability: s.reliabilityScore,
          reliabilityScore: s.reliabilityScore,
          official: s.official,
          verified: s.verified,
          language: s.language,
          active: true,
          enabled: true,
          crawlAllowed: s.crawlAllowed ?? false,
        },
      });
      await prisma.sourceRateLimit.create({
        data: {
          sourceId: created.id,
          requestsPerMinute: s.type === 'STRUCTURED_DATABASE' ? 30 : 6,
          requestsPerHour: s.type === 'STRUCTURED_DATABASE' ? 300 : 60,
          requestsPerDay: s.type === 'STRUCTURED_DATABASE' ? 2000 : 200,
        },
      });
    }
  }

  await prisma.intelligenceConfig.upsert({
    where: { key: 'source_weights' },
    create: {
      key: 'source_weights',
      value: {
        OFFICIAL_PRODUCTION: 1,
        OFFICIAL_MOVIE: 1,
        OFFICIAL_DISTRIBUTOR: 0.95,
        STRUCTURED_DATABASE: 0.7,
        NEWS_PUBLICATION: 0.75,
        DISCOVERY_ONLY: 0.25,
      },
    },
    update: {},
  });

  await prisma.intelligenceConfig.upsert({
    where: { key: 'monthly_schedule' },
    create: {
      key: 'monthly_schedule',
      value: {
        freq: 'MONTHLY',
        dayOfMonth: 1,
        hourUtc: 3,
        runType: 'MONTHLY_FILM_INTELLIGENCE_RUN',
      },
    },
    update: {},
  });
}

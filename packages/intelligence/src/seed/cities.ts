import type { PrismaClient } from '@prisma/client';

export const KARNATAKA_CITIES: { slug: string; nameEn: string; nameKn: string; sortOrder: number }[] = [
  { slug: 'bengaluru', nameEn: 'Bengaluru', nameKn: 'ಬೆಂಗಳೂರು', sortOrder: 1 },
  { slug: 'mysuru', nameEn: 'Mysuru', nameKn: 'ಮೈಸೂರು', sortOrder: 2 },
  { slug: 'mangaluru', nameEn: 'Mangaluru', nameKn: 'ಮಂಗಳೂರು', sortOrder: 3 },
  { slug: 'hubballi', nameEn: 'Hubballi', nameKn: 'ಹುಬ್ಬಳ್ಳಿ', sortOrder: 4 },
  { slug: 'dharwad', nameEn: 'Dharwad', nameKn: 'ಧಾರವಾಡ', sortOrder: 5 },
  { slug: 'belagavi', nameEn: 'Belagavi', nameKn: 'ಬೆಳಗಾವಿ', sortOrder: 6 },
  { slug: 'shivamogga', nameEn: 'Shivamogga', nameKn: 'ಶಿವಮೊಗ್ಗ', sortOrder: 7 },
  { slug: 'tumakuru', nameEn: 'Tumakuru', nameKn: 'ತುಮಕೂರು', sortOrder: 8 },
  { slug: 'davangere', nameEn: 'Davangere', nameKn: 'ದಾವಣಗೆರೆ', sortOrder: 9 },
  { slug: 'ballari', nameEn: 'Ballari', nameKn: 'ಬಳ್ಳಾರಿ', sortOrder: 10 },
  { slug: 'kalaburagi', nameEn: 'Kalaburagi', nameKn: 'ಕಲಬುರಗಿ', sortOrder: 11 },
  { slug: 'udupi', nameEn: 'Udupi', nameKn: 'ಉಡುಪಿ', sortOrder: 12 },
  { slug: 'manipal', nameEn: 'Manipal', nameKn: 'ಮಣಿಪಾಲ', sortOrder: 13 },
  { slug: 'mandya', nameEn: 'Mandya', nameKn: 'ಮಂಡ್ಯ', sortOrder: 14 },
  { slug: 'hassan', nameEn: 'Hassan', nameKn: 'ಹಾಸನ', sortOrder: 15 },
  { slug: 'vijayapura', nameEn: 'Vijayapura', nameKn: 'ವಿಜಯಪುರ', sortOrder: 16 },
];

export async function seedCitiesAndTheatreSources(prisma: PrismaClient) {
  for (const c of KARNATAKA_CITIES) {
    await prisma.city.upsert({
      where: { slug: c.slug },
      create: { ...c, state: 'Karnataka', active: true },
      update: { nameEn: c.nameEn, nameKn: c.nameKn, sortOrder: c.sortOrder, active: true },
    });
  }

  const booking = [
    { name: 'BookMyShow', url: 'https://in.bookmyshow.com', type: 'BOOKING_PLATFORM' as const },
    { name: 'District', url: 'https://www.district.in', type: 'BOOKING_PLATFORM' as const },
    { name: 'Paytm Movies', url: 'https://paytm.com/movies', type: 'BOOKING_PLATFORM' as const },
  ];

  for (const s of booking) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      await prisma.source.update({
        where: { id: existing.id },
        data: {
          type: s.type,
          url: s.url,
          priority: 2,
          reliabilityScore: 0.9,
          official: false,
          verified: true,
          crawlAllowed: false, // authorized API required — do not scrape
          active: true,
          enabled: true,
        },
      });
    } else {
      await prisma.source.create({
        data: {
          name: s.name,
          url: s.url,
          type: s.type,
          priority: 2,
          reliability: 0.9,
          reliabilityScore: 0.9,
          official: false,
          verified: true,
          crawlAllowed: false,
          active: true,
          enabled: true,
        },
      });
    }
  }

  await prisma.intelligenceConfig.upsert({
    where: { key: 'daily_schedule' },
    create: {
      key: 'daily_schedule',
      value: {
        freq: 'DAILY',
        timezone: 'Asia/Kolkata',
        discoveryHourIst: 6,
        verificationHourIst: 10,
        theatreHourIst: 18,
        reconciliationHourIst: 22,
        recentReleaseDays: 7,
      },
    },
    update: {},
  });
}

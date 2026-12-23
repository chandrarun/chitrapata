import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Karnataka cities + theatre availability sources…');
  // Inline seed to avoid cross-package import issues in seed scripts
  const cities = [
    ['bengaluru', 'Bengaluru', 'ಬೆಂಗಳೂರು', 1],
    ['mysuru', 'Mysuru', 'ಮೈಸೂರು', 2],
    ['mangaluru', 'Mangaluru', 'ಮಂಗಳೂರು', 3],
    ['hubballi', 'Hubballi', 'ಹುಬ್ಬಳ್ಳಿ', 4],
    ['dharwad', 'Dharwad', 'ಧಾರವಾಡ', 5],
    ['belagavi', 'Belagavi', 'ಬೆಳಗಾವಿ', 6],
    ['shivamogga', 'Shivamogga', 'ಶಿವಮೊಗ್ಗ', 7],
    ['tumakuru', 'Tumakuru', 'ತುಮಕೂರು', 8],
    ['davangere', 'Davangere', 'ದಾವಣಗೆರೆ', 9],
    ['ballari', 'Ballari', 'ಬಳ್ಳಾರಿ', 10],
    ['kalaburagi', 'Kalaburagi', 'ಕಲಬುರಗಿ', 11],
    ['udupi', 'Udupi', 'ಉಡುಪಿ', 12],
    ['manipal', 'Manipal', 'ಮಣಿಪಾಲ', 13],
    ['mandya', 'Mandya', 'ಮಂಡ್ಯ', 14],
    ['hassan', 'Hassan', 'ಹಾಸನ', 15],
    ['vijayapura', 'Vijayapura', 'ವಿಜಯಪುರ', 16],
  ] as const;

  for (const [slug, nameEn, nameKn, sortOrder] of cities) {
    await prisma.city.upsert({
      where: { slug },
      create: { slug, nameEn, nameKn, sortOrder, state: 'Karnataka', active: true },
      update: { nameEn, nameKn, sortOrder, active: true },
    });
  }

  for (const s of [
    { name: 'BookMyShow', url: 'https://in.bookmyshow.com' },
    { name: 'District', url: 'https://www.district.in' },
    { name: 'Paytm Movies', url: 'https://paytm.com/movies' },
  ]) {
    const existing = await prisma.source.findFirst({ where: { name: s.name } });
    if (existing) {
      await prisma.source.update({
        where: { id: existing.id },
        data: {
          type: 'BOOKING_PLATFORM',
          url: s.url,
          crawlAllowed: false,
          active: true,
          reliabilityScore: 0.9,
        },
      });
    } else {
      await prisma.source.create({
        data: {
          name: s.name,
          url: s.url,
          type: 'BOOKING_PLATFORM',
          priority: 2,
          reliability: 0.9,
          reliabilityScore: 0.9,
          crawlAllowed: false,
          active: true,
          enabled: true,
          verified: true,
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

  console.log(`Cities: ${cities.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

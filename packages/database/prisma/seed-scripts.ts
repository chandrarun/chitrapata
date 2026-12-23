import { PrismaClient, ScriptType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const belagu = await prisma.movie.findUnique({ where: { slug: 'belagu' } });
  const second = await prisma.movie.findFirst({
    where: { NOT: { slug: 'belagu' } },
    orderBy: { createdAt: 'asc' },
  });

  const rows = [
    {
      slug: 'belagu-screenplay',
      titleEn: 'Belagu — Screenplay',
      titleKn: 'ಬೆಳಗು — ಚಿತ್ರಕಥೆ',
      summaryEn: 'Full demo screenplay for Belagu. Placeholder PDF for the archive viewer.',
      summaryKn: 'ಬೆಳಗು ಚಿತ್ರದ ಡೆಮೊ ಚಿತ್ರಕಥೆ. ಪಿಡಿಎಫ್ ವೀಕ್ಷಕಕ್ಕಾಗಿ ಮಾದರಿ ದಾಖಲೆ.',
      pdfUrl: '/scripts/belagu-screenplay.pdf',
      type: ScriptType.SCREENPLAY,
      pageCount: 112,
      year: 2024,
      writers: 'Demo Writers Room',
      movieId: belagu?.id ?? null,
      featured: true,
    },
    {
      slug: 'belagu-dialogue',
      titleEn: 'Belagu — Dialogue Continuity',
      titleKn: 'ಬೆಳಗು — ಸಂಭಾಷಣೆ',
      summaryEn: 'Selected dialogue continuity pages from the Belagu draft.',
      summaryKn: 'ಬೆಳಗು ಕರಡಿನಿಂದ ಆಯ್ದ ಸಂಭಾಷಣೆ ಪುಟಗಳು.',
      pdfUrl: '/scripts/belagu-dialogue.pdf',
      type: ScriptType.DIALOGUE,
      pageCount: 48,
      year: 2024,
      writers: 'Demo Dialogue Team',
      movieId: belagu?.id ?? null,
      featured: false,
    },
    {
      slug: 'kaveri-nadi-treatment',
      titleEn: 'Kaveri Nadi — Treatment',
      titleKn: 'ಕಾವೇರಿ ನದಿ — ಟ್ರೀಟ್‌ಮೆಂಟ್',
      summaryEn: 'Story treatment sample for browsing the Scripts catalogue.',
      summaryKn: 'ಸ್ಕ್ರಿಪ್ಟ್ ಸಂಗ್ರಹ ವೀಕ್ಷಿಸಲು ಕಥಾ ಟ್ರೀಟ್‌ಮೆಂಟ್ ಮಾದರಿ.',
      pdfUrl: '/scripts/kaveri-nadi-treatment.pdf',
      type: ScriptType.TREATMENT,
      pageCount: 24,
      year: 2023,
      writers: 'Archive Contributor',
      movieId: second?.id ?? null,
      featured: false,
    },
    {
      slug: 'sandalwood-anthology-synopsis',
      titleEn: 'Sandalwood Anthology — Synopsis',
      titleKn: 'ಸ್ಯಾಂಡಲ್‌ವುಡ್ ಸಂಕಲನ — ಸಾರಾಂಶ',
      summaryEn: 'Short synopsis booklet illustrating multi-film catalogue entries.',
      summaryKn: 'ಬಹು ಚಿತ್ರಗಳ ಸ್ಕ್ರಿಪ್ಟ್ ಪಟ್ಟಿಗೆ ಉದಾಹರಣೆಯಾದ ಸಣ್ಣ ಸಾರಾಂಶ ಪುಸ್ತಕ.',
      pdfUrl: '/scripts/sandalwood-anthology-synopsis.pdf',
      type: ScriptType.SYNOPSIS,
      pageCount: 16,
      year: 2022,
      writers: 'Chitrapata Archive',
      movieId: null,
      featured: true,
    },
  ];

  for (const row of rows) {
    await prisma.script.upsert({
      where: { slug: row.slug },
      create: row,
      update: row,
    });
  }

  console.log(`Upserted ${rows.length} scripts`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

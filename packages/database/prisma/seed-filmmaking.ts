/**
 * Idempotent Filmmaking Learning Hub seed.
 * Departments, topics (from product brief), source priorities, trusted sources.
 * No mock videos.
 *
 * Usage: pnpm --filter @chitrapata/database seed:filmmaking
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { FilmmakingSourceType, PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

const DEPARTMENTS: {
  code: string;
  slug: string;
  nameEn: string;
  descriptionEn: string;
  displayOrder: number;
  topics: string[];
}[] = [
  {
    code: 'SCRIPT_WRITING',
    slug: 'script-writing',
    nameEn: 'Script Writing',
    descriptionEn: 'Learn story craft, structure, dialogue, and screenplay form for film.',
    displayOrder: 1,
    topics: [
      'Story',
      'Idea & Premise',
      'Theme',
      'Logline',
      'Character Development',
      'Character Arc',
      'Conflict',
      'Three Act Structure',
      'Story Structure',
      'Scene Structure',
      'Screenplay Format',
      'Dialogue',
      'Subtext',
      'Visual Writing',
      'Plot',
      'Pacing',
      'Screenplay Analysis',
      'Adaptation',
      'Short Film Writing',
      'Feature Film Writing',
    ],
  },
  {
    code: 'DIRECTION',
    slug: 'direction',
    nameEn: 'Direction',
    descriptionEn: 'Direct scenes, actors, and visual storytelling from page to screen.',
    displayOrder: 2,
    topics: [
      "Director's Role",
      'Visual Storytelling',
      'Scene Construction',
      'Blocking',
      'Mise-en-scène',
      'Working With Actors',
      'Directing Dialogue',
      'Directing Action',
      'Shot Division',
      'Shot Selection',
      'Camera Blocking',
      'Staging',
      'Performance Direction',
      'Continuity',
      'Working With Cinematographer',
      'Working With Editor',
      'Working With Music',
      'Directorial Style',
      'Scene Analysis',
      'Film Analysis',
    ],
  },
  {
    code: 'CINEMATOGRAPHY',
    slug: 'cinematography',
    nameEn: 'Cinematography',
    descriptionEn: 'Camera, lenses, lighting, and the visual language of cinema.',
    displayOrder: 3,
    topics: [
      'Camera Fundamentals',
      'Exposure',
      'Aperture',
      'Shutter Speed',
      'ISO',
      'Lenses',
      'Focal Length',
      'Depth of Field',
      'Composition',
      'Framing',
      'Camera Movement',
      'Lighting',
      'Natural Light',
      'Artificial Light',
      'Color Temperature',
      'White Balance',
      'Visual Language',
      'Shot Design',
      'Camera Blocking',
      'Color Science',
      'Digital Cinema',
      'Film Formats',
      'Cinematography Analysis',
    ],
  },
  {
    code: 'MUSIC_COMPOSITION',
    slug: 'music-composition',
    nameEn: 'Music Composition',
    descriptionEn: 'Film scoring, themes, orchestration, and music for picture.',
    displayOrder: 4,
    topics: [
      'Film Music Fundamentals',
      'Film Scoring',
      'Theme',
      'Leitmotif',
      'Character Theme',
      'Mood',
      'Emotion',
      'Melody',
      'Harmony',
      'Rhythm',
      'Orchestration',
      'Instrumentation',
      'Background Score',
      'Song Composition',
      'Music Placement',
      'Scene Scoring',
      'Working With Director',
      'Working With Editor',
      'Sync',
      'Sound and Music Relationship',
      'Film Score Analysis',
    ],
  },
];

const SOURCE_PRIORITIES: {
  category: FilmmakingSourceType;
  priorityScore: number;
  label: string;
}[] = [
  { category: FilmmakingSourceType.OFFICIAL_INDUSTRY, priorityScore: 100, label: 'Official industry' },
  { category: FilmmakingSourceType.FILM_SCHOOL, priorityScore: 95, label: 'Film school' },
  { category: FilmmakingSourceType.OFFICIAL_SOFTWARE_TRAINING, priorityScore: 95, label: 'Official software training' },
  { category: FilmmakingSourceType.EDUCATIONAL_PLATFORM, priorityScore: 90, label: 'Educational platform' },
  { category: FilmmakingSourceType.ESTABLISHED_FILMMAKING_EDUCATOR, priorityScore: 85, label: 'Established filmmaking educator' },
  { category: FilmmakingSourceType.PROFESSIONAL_CREATOR, priorityScore: 85, label: 'Professional creator' },
  { category: FilmmakingSourceType.OPEN_EDUCATIONAL_RESOURCE, priorityScore: 80, label: 'Open educational resource' },
  { category: FilmmakingSourceType.GENERAL_SOURCE, priorityScore: 65, label: 'General source' },
];

const ALL_DEPTS = ['SCRIPT_WRITING', 'DIRECTION', 'CINEMATOGRAPHY', 'MUSIC_COMPOSITION'];

const TRUSTED_SOURCES: {
  name: string;
  websiteUrl: string;
  sourceType: FilmmakingSourceType;
  official: boolean;
  departments: string[];
}[] = [
  {
    name: 'ARRI Academy',
    websiteUrl: 'https://www.arri.com/en/academy',
    sourceType: FilmmakingSourceType.OFFICIAL_INDUSTRY,
    official: true,
    departments: ['CINEMATOGRAPHY', 'DIRECTION'],
  },
  {
    name: 'Blackmagic Design Training',
    websiteUrl: 'https://www.blackmagicdesign.com/support/training',
    sourceType: FilmmakingSourceType.OFFICIAL_SOFTWARE_TRAINING,
    official: true,
    departments: ['CINEMATOGRAPHY', 'DIRECTION'],
  },
  {
    name: 'Adobe education',
    websiteUrl: 'https://www.adobe.com/education.html',
    sourceType: FilmmakingSourceType.OFFICIAL_SOFTWARE_TRAINING,
    official: true,
    departments: ALL_DEPTS,
  },
  {
    // Trusted educator registry entry for discovery priority only — do not scrape or
    // republish StudioBinder articles, curriculum text, or site design.
    name: 'StudioBinder',
    websiteUrl: 'https://www.studiobinder.com',
    sourceType: FilmmakingSourceType.EDUCATIONAL_PLATFORM,
    official: false,
    departments: ['SCRIPT_WRITING', 'DIRECTION', 'CINEMATOGRAPHY'],
  },
  {
    name: 'Film Riot',
    websiteUrl: 'https://www.youtube.com/@filmriot',
    sourceType: FilmmakingSourceType.ESTABLISHED_FILMMAKING_EDUCATOR,
    official: false,
    departments: ['DIRECTION', 'CINEMATOGRAPHY'],
  },
  {
    name: 'Indy Mogul',
    websiteUrl: 'https://www.youtube.com/@IndyMogul',
    sourceType: FilmmakingSourceType.PROFESSIONAL_CREATOR,
    official: false,
    departments: ['DIRECTION', 'CINEMATOGRAPHY'],
  },
  {
    name: 'RocketJump Film School',
    websiteUrl: 'https://www.youtube.com/@RJFS',
    sourceType: FilmmakingSourceType.FILM_SCHOOL,
    official: false,
    departments: ['DIRECTION', 'CINEMATOGRAPHY', 'SCRIPT_WRITING'],
  },
  {
    name: 'Every Frame a Painting',
    websiteUrl: 'https://www.youtube.com/@everyframeapainting',
    sourceType: FilmmakingSourceType.ESTABLISHED_FILMMAKING_EDUCATOR,
    official: false,
    departments: ['DIRECTION', 'CINEMATOGRAPHY'],
  },
  {
    name: 'Lessons from the Screenplay',
    websiteUrl: 'https://www.youtube.com/@LessonsfromtheScreenplay',
    sourceType: FilmmakingSourceType.ESTABLISHED_FILMMAKING_EDUCATOR,
    official: false,
    departments: ['SCRIPT_WRITING', 'DIRECTION'],
  },
  {
    name: 'Berklee Online — Film Scoring',
    websiteUrl: 'https://online.berklee.edu',
    sourceType: FilmmakingSourceType.FILM_SCHOOL,
    official: true,
    departments: ['MUSIC_COMPOSITION'],
  },
  {
    name: 'Spitfire Audio education',
    websiteUrl: 'https://www.spitfireaudio.com',
    sourceType: FilmmakingSourceType.OFFICIAL_SOFTWARE_TRAINING,
    official: true,
    departments: ['MUSIC_COMPOSITION'],
  },
  {
    name: 'Film Music Notes',
    websiteUrl: 'https://www.filmmusicnotes.com',
    sourceType: FilmmakingSourceType.EDUCATIONAL_PLATFORM,
    official: false,
    departments: ['MUSIC_COMPOSITION'],
  },
];

async function main() {
  console.log('Seeding Filmmaking Learning Hub…');

  const priorityByCategory = new Map<FilmmakingSourceType, number>();
  for (const p of SOURCE_PRIORITIES) {
    priorityByCategory.set(p.category, p.priorityScore);
    await prisma.filmmakingSourcePriority.upsert({
      where: { category: p.category },
      create: {
        id: randomUUID(),
        category: p.category,
        priorityScore: p.priorityScore,
        label: p.label,
      },
      update: {
        priorityScore: p.priorityScore,
        label: p.label,
      },
    });
  }
  console.log(`  Source priorities: ${SOURCE_PRIORITIES.length}`);

  for (const dept of DEPARTMENTS) {
    const department = await prisma.filmmakingDepartment.upsert({
      where: { code: dept.code },
      create: {
        id: randomUUID(),
        code: dept.code,
        slug: dept.slug,
        nameEn: dept.nameEn,
        descriptionEn: dept.descriptionEn,
        displayOrder: dept.displayOrder,
        isActive: true,
      },
      update: {
        slug: dept.slug,
        nameEn: dept.nameEn,
        descriptionEn: dept.descriptionEn,
        displayOrder: dept.displayOrder,
        isActive: true,
      },
    });

    let topicOrder = 0;
    for (const nameEn of dept.topics) {
      topicOrder += 1;
      const slug = slugify(nameEn);
      await prisma.filmmakingTopic.upsert({
        where: {
          departmentId_slug: { departmentId: department.id, slug },
        },
        create: {
          id: randomUUID(),
          departmentId: department.id,
          slug,
          nameEn,
          displayOrder: topicOrder,
          isActive: true,
        },
        update: {
          nameEn,
          displayOrder: topicOrder,
          isActive: true,
        },
      });
    }
    console.log(`  ${dept.code}: ${dept.topics.length} topics`);
  }

  for (const src of TRUSTED_SOURCES) {
    const authorityLevel = priorityByCategory.get(src.sourceType) ?? 65;
    const existing = await prisma.filmmakingEducationalSource.findFirst({
      where: { name: src.name },
    });
    const data = {
      name: src.name,
      websiteUrl: src.websiteUrl,
      sourceType: src.sourceType,
      authorityLevel,
      official: src.official,
      languageSupport: ['ENGLISH'],
      departments: src.departments,
      active: true,
      apiSupported: false,
      embeddingSupported: false,
    };
    if (existing) {
      await prisma.filmmakingEducationalSource.update({
        where: { id: existing.id },
        data,
      });
    } else {
      await prisma.filmmakingEducationalSource.create({
        data: { id: randomUUID(), ...data },
      });
    }
  }
  console.log(`  Trusted sources: ${TRUSTED_SOURCES.length}`);
  console.log('Done (no videos seeded).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

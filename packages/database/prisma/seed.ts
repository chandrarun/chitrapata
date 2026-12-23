import {
  GalleryCategory,
  MovieStatus,
  NewsCategory,
  PersonProfession,
  PrismaClient,
  CalendarEventType,
  SourceType,
  VideoType,
  ScriptType,
} from '@prisma/client';

const prisma = new PrismaClient();

function img(seed: string, w = 800, h = 1200) {
  return `https://picsum.photos/seed/${seed}/${w}/${h}`;
}

async function main() {
  console.log('Seeding ಚಿತ್ರಪಟ demo data...');

  // Intelligence tables (order matters for FKs)
  await prisma.aIUpdate.deleteMany();
  await prisma.evidence.deleteMany();
  await prisma.changeRecord.deleteMany();
  await prisma.conflict.deleteMany();
  await prisma.intelligenceMovieEvent.deleteMany();
  await prisma.filmCandidate.deleteMany();
  await prisma.entityAlias.deleteMany();
  await prisma.fetchedResource.deleteMany();
  await prisma.sourceRateLimit.deleteMany();
  await prisma.sourceAlias.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.intelligenceConfig.deleteMany();
  await prisma.distributor.deleteMany();

  await prisma.galleryImagePerson.deleteMany();
  await prisma.galleryImage.deleteMany();
  await prisma.gallery.deleteMany();
  await prisma.script.deleteMany();
  await prisma.newsArticlePerson.deleteMany();
  await prisma.newsArticle.deleteMany();
  await prisma.calendarEvent.deleteMany();
  await prisma.movieEvent.deleteMany();
  await prisma.productionTimelineItem.deleteMany();
  await prisma.video.deleteMany();
  await prisma.movieCast.deleteMany();
  await prisma.movieCrew.deleteMany();
  await prisma.movieGenre.deleteMany();
  await prisma.movieProductionCompany.deleteMany();
  await prisma.personRole.deleteMany();
  await prisma.movie.deleteMany();
  await prisma.person.deleteMany();
  await prisma.genre.deleteMany();
  await prisma.productionCompany.deleteMany();
  await prisma.source.deleteMany();
  await prisma.adminUser.deleteMany();

  const genres = await Promise.all(
    [
      ['drama', 'Drama', 'ನಾಟಕ'],
      ['action', 'Action', 'ಆಕ್ಷನ್'],
      ['thriller', 'Thriller', 'ಥ್ರಿಲ್ಲರ್'],
      ['romance', 'Romance', 'ರೊಮ್ಯಾನ್ಸ್'],
      ['family', 'Family', 'ಕುಟುಂಬ'],
      ['period', 'Period', 'ಐತಿಹಾಸಿಕ'],
      ['comedy', 'Comedy', 'ಹಾಸ್ಯ'],
      ['crime', 'Crime', 'ಕ್ರೈಮ್'],
    ].map(([slug, nameEn, nameKn]) =>
      prisma.genre.create({ data: { slug, nameEn, nameKn } }),
    ),
  );

  const companies = await Promise.all([
    prisma.productionCompany.create({
      data: { slug: 'honnina-films', nameEn: 'Honnina Films', nameKn: 'ಹೊನ್ನಿನ ಫಿಲ್ಮ್ಸ್' },
    }),
    prisma.productionCompany.create({
      data: { slug: 'belaku-studios', nameEn: 'Belaku Studios', nameKn: 'ಬೆಳಕು ಸ್ಟುಡಿಯೋಸ್' },
    }),
    prisma.productionCompany.create({
      data: { slug: 'kadu-pictures', nameEn: 'Kadu Pictures', nameKn: 'ಕಾಡು ಪಿಕ್ಚರ್ಸ್' },
    }),
  ]);

  const sources = await Promise.all([
    prisma.source.create({
      data: {
        name: 'Chitrapata Editorial',
        url: 'https://chitrapata.local/editorial',
        type: SourceType.DATABASE,
        reliability: 1,
      },
    }),
    prisma.source.create({
      data: {
        name: 'Demo Trade Desk',
        url: 'https://example.com/trade',
        type: SourceType.NEWS,
        reliability: 0.7,
      },
    }),
  ]);

  const peopleData = [
    { slug: 'arjun-hegde', nameEn: 'Arjun Hegde', nameKn: 'ಅರ್ಜುನ್ ಹೆಗಡೆ', roles: [PersonProfession.ACTOR], featured: true },
    { slug: 'meghana-rao', nameEn: 'Meghana Rao', nameKn: 'ಮೇಘನಾ ರಾವ್', roles: [PersonProfession.ACTRESS], featured: true },
    { slug: 'surya-kiran', nameEn: 'Surya Kiran', nameKn: 'ಸೂರ್ಯ ಕಿರಣ್', roles: [PersonProfession.DIRECTOR, PersonProfession.WRITER], featured: true },
    { slug: 'divya-shenoy', nameEn: 'Divya Shenoy', nameKn: 'ದಿವ್ಯಾ ಶೆನಾಯ್', roles: [PersonProfession.ACTRESS], featured: true },
    { slug: 'ravi-bhat', nameEn: 'Ravi Bhat', nameKn: 'ರವಿ ಭಟ್', roles: [PersonProfession.CINEMATOGRAPHER], featured: false },
    { slug: 'ananya-prasad', nameEn: 'Ananya Prasad', nameKn: 'ಅನನ್ಯಾ ಪ್ರಸಾದ್', roles: [PersonProfession.EDITOR], featured: false },
    { slug: 'karthik-mallya', nameEn: 'Karthik Mallya', nameKn: 'ಕಾರ್ತಿಕ್ ಮಲ್ಯ', roles: [PersonProfession.MUSIC_DIRECTOR], featured: true },
    { slug: 'leela-nayak', nameEn: 'Leela Nayak', nameKn: 'ಲೀಲಾ ನಾಯಕ್', roles: [PersonProfession.PRODUCER], featured: false },
    { slug: 'vikram-g', nameEn: 'Vikram G', nameKn: 'ವಿಕ್ರಮ್ ಜಿ', roles: [PersonProfession.ACTOR], featured: false },
    { slug: 'pooja-kamath', nameEn: 'Pooja Kamath', nameKn: 'ಪೂಜಾ ಕಾಮತ್', roles: [PersonProfession.COSTUME_DESIGNER], featured: false },
    { slug: 'naveen-kulkarni', nameEn: 'Naveen Kulkarni', nameKn: 'ನವೀನ್ ಕುಲಕರ್ಣಿ', roles: [PersonProfession.WRITER], featured: false },
    { slug: 'isha-menon', nameEn: 'Isha Menon', nameKn: 'ಇಷಾ ಮೆನನ್', roles: [PersonProfession.ACTRESS], featured: false },
  ] as const;

  const people = [];
  for (const p of peopleData) {
    const person = await prisma.person.create({
      data: {
        slug: p.slug,
        nameEn: p.nameEn,
        nameKn: p.nameKn,
        portraitUrl: img(`person-${p.slug}`, 600, 800),
        featured: p.featured,
        isDemo: true,
        bioEn: `${p.nameEn} is a Kannada cinema professional (demo profile for Chitrapata Phase 1).`,
        bioKn: `${p.nameKn} ಕನ್ನಡ ಚಿತ್ರರಂಗದ ವೃತ್ತಿಪರರು (ಚಿತ್ರಪಟ ಡೆಮೊ ಡೇಟಾ).`,
        roles: {
          create: p.roles.map((profession, i) => ({
            profession,
            isPrimary: i === 0,
          })),
        },
      },
    });
    people.push(person);
  }

  const bySlug = Object.fromEntries(people.map((p) => [p.slug, p]));

  const moviesSpec = [
    {
      slug: 'belagu',
      titleEn: 'Belagu',
      titleKn: 'ಬೆಳಗು',
      status: MovieStatus.THEATRICAL,
      year: 2026,
      featured: true,
      genres: ['drama', 'family'],
      company: 'belaku-studios',
      cast: ['arjun-hegde', 'meghana-rao'],
      director: 'surya-kiran',
    },
    {
      slug: 'kaduva-patha',
      titleEn: 'Kaduva Patha',
      titleKn: 'ಕಾಡುವ ಪಥ',
      status: MovieStatus.SHOOTING,
      year: 2026,
      featured: true,
      genres: ['thriller', 'action'],
      company: 'kadu-pictures',
      cast: ['vikram-g', 'divya-shenoy'],
      director: 'surya-kiran',
    },
    {
      slug: 'honnina-hejje',
      titleEn: 'Honnina Hejje',
      titleKn: 'ಹೊನ್ನಿನ ಹೆಜ್ಜೆ',
      status: MovieStatus.POST_PRODUCTION,
      year: 2026,
      featured: false,
      genres: ['period', 'drama'],
      company: 'honnina-films',
      cast: ['arjun-hegde', 'isha-menon'],
      director: 'surya-kiran',
    },
    {
      slug: 'neeli-belaku',
      titleEn: 'Neeli Belaku',
      titleKn: 'ನೀಲಿ ಬೆಳಕು',
      status: MovieStatus.READY,
      year: 2026,
      featured: true,
      genres: ['romance', 'drama'],
      company: 'belaku-studios',
      cast: ['meghana-rao', 'vikram-g'],
      director: 'naveen-kulkarni',
    },
    {
      slug: 'mane-matthu',
      titleEn: 'Mane Matthu',
      titleKn: 'ಮನೆ ಮತ್ತು',
      status: MovieStatus.ANNOUNCED,
      year: 2027,
      featured: false,
      genres: ['family', 'comedy'],
      company: 'honnina-films',
      cast: ['divya-shenoy', 'arjun-hegde'],
      director: 'surya-kiran',
    },
    {
      slug: 'ratha-sakshi',
      titleEn: 'Ratha Sakshi',
      titleKn: 'ರಕ್ತ ಸಾಕ್ಷಿ',
      status: MovieStatus.PRE_PRODUCTION,
      year: 2027,
      featured: false,
      genres: ['crime', 'thriller'],
      company: 'kadu-pictures',
      cast: ['vikram-g', 'meghana-rao'],
      director: 'naveen-kulkarni',
    },
    {
      slug: 'hasiru-hora',
      titleEn: 'Hasiru Hora',
      titleKn: 'ಹಸಿರು ಹೊರ',
      status: MovieStatus.RELEASED,
      year: 2025,
      featured: false,
      genres: ['drama'],
      company: 'belaku-studios',
      cast: ['arjun-hegde', 'isha-menon'],
      director: 'surya-kiran',
    },
    {
      slug: 'ott-night',
      titleEn: 'Ottu Night',
      titleKn: 'ಒತ್ತು ನೈಟ್',
      status: MovieStatus.OTT,
      year: 2025,
      featured: false,
      genres: ['thriller', 'comedy'],
      company: 'honnina-films',
      cast: ['divya-shenoy', 'vikram-g'],
      director: 'naveen-kulkarni',
    },
    {
      slug: 'banada-geethe',
      titleEn: 'Banada Geethe',
      titleKn: 'ಬನದ ಗೀತೆ',
      status: MovieStatus.SHOOTING_COMPLETED,
      year: 2026,
      featured: false,
      genres: ['period', 'romance'],
      company: 'kadu-pictures',
      cast: ['meghana-rao', 'arjun-hegde'],
      director: 'surya-kiran',
    },
    {
      slug: 'city-lights-kn',
      titleEn: 'Nagara Deepa',
      titleKn: 'ನಗರ ದೀಪ',
      status: MovieStatus.THEATRICAL,
      year: 2026,
      featured: false,
      genres: ['drama', 'crime'],
      company: 'belaku-studios',
      cast: ['vikram-g', 'divya-shenoy'],
      director: 'naveen-kulkarni',
    },
  ];

  const statusOrder: MovieStatus[] = [
    MovieStatus.ANNOUNCED,
    MovieStatus.PRE_PRODUCTION,
    MovieStatus.SHOOTING,
    MovieStatus.SHOOTING_COMPLETED,
    MovieStatus.POST_PRODUCTION,
    MovieStatus.READY,
    MovieStatus.RELEASED,
    MovieStatus.THEATRICAL,
    MovieStatus.OTT,
  ];

  const movies = [];
  for (const m of moviesSpec) {
    const statusIdx = statusOrder.indexOf(m.status);
    const movie = await prisma.movie.create({
      data: {
        slug: m.slug,
        titleEn: m.titleEn,
        titleKn: m.titleKn,
        synopsisEn: `${m.titleEn} is a demo Kannada film entry for Chitrapata Phase 1 discovery.`,
        synopsisKn: `${m.titleKn} ಚಿತ್ರಪಟ ಫೇಸ್ 1 ಡೆಮೊ ಕನ್ನಡ ಚಿತ್ರ.`,
        posterUrl: img(`poster-${m.slug}`, 600, 900),
        backdropUrl: img(`backdrop-${m.slug}`, 1600, 900),
        status: m.status,
        year: m.year,
        featured: m.featured,
        isDemo: true,
        certification: 'UA',
        runtimeMinutes: 140 + (m.year % 20),
        releaseDate: m.status === MovieStatus.THEATRICAL || m.status === MovieStatus.RELEASED || m.status === MovieStatus.OTT
          ? new Date(`${m.year}-03-15`)
          : null,
        expectedRelease: m.status === MovieStatus.ANNOUNCED || m.status === MovieStatus.PRE_PRODUCTION
          ? new Date(`${m.year}-11-01`)
          : m.status === MovieStatus.READY
            ? new Date('2026-10-02')
            : null,
        genres: {
          create: m.genres.map((g) => ({
            genreId: genres.find((x) => x.slug === g)!.id,
          })),
        },
        productionCompanies: {
          create: [{ companyId: companies.find((c) => c.slug === m.company)!.id }],
        },
        cast: {
          create: m.cast.map((slug, i) => ({
            personId: bySlug[slug].id,
            character: i === 0 ? 'Lead' : 'Co-lead',
            billing: i,
          })),
        },
        crew: {
          create: [
            { personId: bySlug[m.director].id, role: PersonProfession.DIRECTOR, credit: 'Director' },
            { personId: bySlug['ravi-bhat'].id, role: PersonProfession.CINEMATOGRAPHER, credit: 'Cinematographer' },
            { personId: bySlug['ananya-prasad'].id, role: PersonProfession.EDITOR, credit: 'Editor' },
            { personId: bySlug['karthik-mallya'].id, role: PersonProfession.MUSIC_DIRECTOR, credit: 'Music' },
            { personId: bySlug['leela-nayak'].id, role: PersonProfession.PRODUCER, credit: 'Producer' },
          ],
        },
        timeline: {
          create: statusOrder.map((status, i) => ({
            status,
            completed: i <= statusIdx,
            sortOrder: i,
            occurredAt: i <= statusIdx ? new Date(Date.UTC(m.year - 1, i, 10)) : null,
          })),
        },
      },
    });
    movies.push(movie);
  }

  const belagu = movies.find((m) => m.slug === 'belagu')!;

  for (let i = 0; i < 14; i++) {
    await prisma.newsArticle.create({
      data: {
        slug: `demo-news-${i + 1}`,
        headlineEn: `Demo cinema update ${i + 1}: Kannada industry note`,
        headlineKn: `ಡೆಮೊ ಸುದ್ದಿ ${i + 1}: ಕನ್ನಡ ಚಿತ್ರರಂಗ`,
        summaryEn: 'Editorial demo article for Chitrapata Phase 1. Not a real news claim.',
        summaryKn: 'ಚಿತ್ರಪಟ ಫೇಸ್ 1 ಡೆಮೊ ಸಂಪಾದಕೀಯ ಸುದ್ದಿ.',
        bodyEn: 'This is seeded demo content for local development. Source attribution fields are populated for future AI workflows.',
        bodyKn: 'ಇದು ಸ್ಥಳೀಯ ಅಭಿವೃದ್ಧಿಗಾಗಿ ಸೀಡ್ ಮಾಡಿದ ಡೆಮೊ ವಿಷಯ.',
        imageUrl: img(`news-${i + 1}`, 1200, 700),
        category: Object.values(NewsCategory)[i % Object.values(NewsCategory).length],
        publishedAt: new Date(Date.now() - i * 36e5 * 8),
        sourceId: sources[i % sources.length].id,
        sourceUrl: 'https://example.com/demo-article',
        movieId: movies[i % movies.length].id,
        featured: i < 3,
        isDemo: true,
        people: {
          create: [{ personId: people[i % people.length].id }],
        },
      },
    });
  }

  const gallery = await prisma.gallery.create({
    data: {
      slug: 'belagu-stills',
      titleEn: 'Belagu — Stills',
      titleKn: 'ಬೆಳಗು — ಸ್ಟಿಲ್ಸ್',
      category: GalleryCategory.MOVIES,
      coverUrl: img('gal-belagu', 1200, 800),
      description: 'Demo photography archive set (placeholder images).',
    },
  });

  const bts = await prisma.gallery.create({
    data: {
      slug: 'bts-archive',
      titleEn: 'Behind the Scenes Archive',
      titleKn: 'ಹಿಂದಿನ ದೃಶ್ಯಗಳು',
      category: GalleryCategory.BEHIND_THE_SCENES,
      coverUrl: img('gal-bts', 1200, 800),
    },
  });

  for (let i = 0; i < 36; i++) {
    await prisma.galleryImage.create({
      data: {
        galleryId: i % 2 === 0 ? gallery.id : bts.id,
        movieId: movies[i % movies.length].id,
        src: img(`gal-img-${i}`, 900, 1200 - (i % 3) * 100),
        thumbUrl: img(`gal-img-${i}`, 400, 560),
        altEn: `Demo gallery frame ${i + 1}`,
        altKn: `ಡೆಮೊ ಗ್ಯಾಲರಿ ${i + 1}`,
        captionEn: 'Placeholder photography for Chitrapata demo.',
        captionKn: 'ಚಿತ್ರಪಟ ಡೆಮೊ ಛಾಯಾಚಿತ್ರ.',
        credit: 'Demo Photographer',
        category: i % 2 === 0 ? GalleryCategory.MOVIES : GalleryCategory.BEHIND_THE_SCENES,
        sortOrder: i,
        people: { create: [{ personId: people[i % people.length].id }] },
      },
    });
  }

  const eventTypes = Object.values(CalendarEventType);
  for (let i = 0; i < 18; i++) {
    const d = new Date();
    d.setDate(d.getDate() - 5 + i * 3);
    await prisma.calendarEvent.create({
      data: {
        titleEn: `Demo event ${i + 1}`,
        titleKn: `ಡೆಮೊ ಕಾರ್ಯಕ್ರಮ ${i + 1}`,
        date: d,
        eventType: eventTypes[i % eventTypes.length],
        movieId: movies[i % movies.length].id,
      },
    });
  }

  await prisma.video.create({
    data: {
      titleEn: 'Belagu — Official Trailer (demo)',
      titleKn: 'ಬೆಳಗು — ಟ್ರೈಲರ್ (ಡೆಮೊ)',
      type: VideoType.TRAILER,
      thumbnailUrl: img('trailer-belagu', 1280, 720),
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      movieId: belagu.id,
    },
  });

  const scriptRows: {
    slug: string;
    titleEn: string;
    titleKn: string;
    summaryEn: string;
    summaryKn: string;
    pdfUrl: string;
    type: ScriptType;
    pageCount: number;
    year: number;
    writers: string;
    movieId?: string;
    featured?: boolean;
  }[] = [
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
      movieId: belagu.id,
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
      movieId: belagu.id,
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
      movieId: movies[1]?.id,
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
      featured: true,
    },
  ];

  for (const row of scriptRows) {
    await prisma.script.create({ data: row });
  }

  await prisma.adminUser.create({
    data: {
      email: 'editor@chitrapata.local',
      displayName: 'Phase 1 Editor',
      role: 'EDITOR',
    },
  });

  // Source registry for Chitrapata Cinema Intelligence Agent
  const intelSources: {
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
  ];

  for (const s of intelSources) {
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
      data: {
        sourceId: created.id,
        requestsPerMinute: s.type === SourceType.STRUCTURED_DATABASE ? 30 : 6,
        requestsPerHour: s.type === SourceType.STRUCTURED_DATABASE ? 300 : 60,
        requestsPerDay: s.type === SourceType.STRUCTURED_DATABASE ? 2000 : 200,
      },
    });
  }

  await prisma.intelligenceConfig.create({
    data: {
      key: 'monthly_schedule',
      value: { freq: 'MONTHLY', dayOfMonth: 1, hourUtc: 3 },
    },
  });

  console.log('Seed complete:', {
    movies: movies.length,
    people: people.length,
    genres: genres.length,
    scripts: scriptRows.length,
    intelligenceSources: intelSources.length,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

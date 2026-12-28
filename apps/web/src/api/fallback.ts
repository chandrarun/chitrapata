import { apiGet, ApiClientError } from './client.ts';
import {
  getGalleryImages,
  getLatestNews,
  getMovieBySlug,
  getMovies,
  getNews,
  getNewsBySlug,
  getNowShowing,
  getPeople,
  getPersonBySlug,
  getUpcoming,
  searchAll,
} from '../services/index.ts';
import { movies as mockMovies } from '../data/movies.ts';
import { people as mockPeople } from '../data/people.ts';

async function withFallback<T>(path: string, fallback: () => Promise<T>): Promise<T> {
  try {
    return await apiGet<T>(path);
  } catch (err) {
    // Sample data is only for local development without an API. In production, surface the
    // error so pages show their retry state instead of passing off fake data as real.
    if (import.meta.env.PROD) throw err;
    console.warn(`[api fallback] ${path}`, err instanceof ApiClientError ? err.message : err);
    return fallback();
  }
}

function paginate<T>(items: T[], page = 1, pageSize = 20) {
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 0 },
  };
}

function mapMovie(m: (typeof mockMovies)[number]) {
  return {
    id: m.id,
    slug: m.slug,
    titleEn: m.title,
    titleKn: m.kannadaTitle,
    posterUrl: m.poster,
    backdropUrl: m.backdrop,
    status: m.status.toUpperCase().replaceAll('-', '_'),
    synopsisEn: m.synopsis,
    synopsisKn: m.kannadaSynopsis,
    year: m.releaseDate ? Number(m.releaseDate.slice(0, 4)) : null,
    releaseDate: m.releaseDate,
    runtimeMinutes: m.runtimeMinutes,
    certification: m.certification,
    genres: m.genre.map((nameEn) => ({ genre: { nameEn, nameKn: nameEn } })),
    cast: m.cast.map((c) => ({
      character: c.character,
      person: {
        slug: c.personId,
        nameEn: c.personId,
        nameKn: undefined as string | undefined,
        portraitUrl: null as string | null,
      },
    })),
    crew: m.crew.map((c) => ({
      credit: c.crewRole,
      role: c.crewRole,
      person: { slug: c.personId, nameEn: c.personId, nameKn: undefined as string | undefined },
    })),
    timeline: m.timeline.map((t) => ({
      status: t.stage.toUpperCase().replaceAll('-', '_'),
      completed: t.completed,
    })),
    galleryImages: [] as { id: string; src: string; captionEn?: string | null }[],
    news: [] as { slug: string; headlineEn: string; headlineKn?: string | null }[],
    videos: [] as { titleEn: string; url: string; type: string }[],
  };
}

export async function fetchCinemaToday() {
  return withFallback('/stats/cinema-today', async () => {
    const [now, upcoming, all] = await Promise.all([getNowShowing(), getUpcoming(), getMovies()]);
    return {
      data: {
        nowShowing: now.length,
        shooting: all.items.filter((m) => m.status === 'shooting').length,
        announced: all.items.filter((m) => m.status === 'announced').length,
        postProduction: all.items.filter((m) => m.status === 'post-production').length,
        releasingThisWeek: upcoming.length,
        trending: (await getLatestNews(10)).length,
      },
    };
  });
}

export async function fetchMovies(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return withFallback(`/movies${q ? `?${q}` : ''}`, async () => {
    let items = mockMovies.map(mapMovie);
    if (params.yearFrom || params.yearTo) {
      const from = params.yearFrom ? Number(params.yearFrom) : -Infinity;
      const to = params.yearTo ? Number(params.yearTo) : Infinity;
      items = items.filter((m) => {
        const y = m.year;
        return typeof y === 'number' && y >= from && y <= to;
      });
    } else if (params.year) {
      items = items.filter((m) => String(m.year) === params.year);
    }
    if (params.status) {
      const key = params.status.toUpperCase();
      const released = new Set(['RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED']);
      if (key === 'UPCOMING' || key === 'READY') {
        items = items.filter((m) => !released.has(String(m.status).toUpperCase()));
        if (key === 'READY') {
          items = (await getUpcoming()).map(mapMovie);
        }
      } else if (key === 'RELEASED') {
        items = items.filter((m) => released.has(String(m.status).toUpperCase()));
      } else if (key === 'THEATRICAL') {
        const showing = await getNowShowing();
        items = showing.map(mapMovie);
      } else {
        const status = params.status.toLowerCase().replaceAll('_', '-');
        items = items.filter(
          (m) => String(m.status).toLowerCase().replaceAll('_', '-') === status,
        );
      }
    }
    if (params.sort === 'releasing-soon') {
      const now = Date.now();
      items = items
        .filter((m) => m.releaseDate && Date.parse(m.releaseDate) > now)
        .sort((a, b) => Date.parse(a.releaseDate!) - Date.parse(b.releaseDate!));
      return paginate(items, Number(params.page ?? 1), Number(params.pageSize ?? 20));
    }
    items = [...items].sort((a, b) => {
      const yearDiff = (b.year ?? 0) - (a.year ?? 0);
      if (yearDiff !== 0) return yearDiff;
      const da = a.releaseDate ? Date.parse(a.releaseDate) : 0;
      const db = b.releaseDate ? Date.parse(b.releaseDate) : 0;
      if (db !== da) return db - da;
      return String(a.titleEn ?? '').localeCompare(String(b.titleEn ?? ''));
    });
    return paginate(items, Number(params.page ?? 1), Number(params.pageSize ?? 20));
  });
}

export async function fetchMovieYears() {
  return withFallback('/movies/years', async () => {
    const years = new Map<number, number>();
    for (const m of mockMovies) {
      const y = m.releaseDate ? Number(m.releaseDate.slice(0, 4)) : null;
      if (y) years.set(y, (years.get(y) ?? 0) + 1);
    }
    const currentYear = new Date().getFullYear();
    const data = [...years.entries()]
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => b.year - a.year);
    if (!data.some((d) => d.year === currentYear)) {
      data.unshift({ year: currentYear, count: 0 });
    }
    const total = data.reduce((sum, d) => sum + d.count, 0);
    return { data, meta: { currentYear, startYear: 1934, total } };
  });
}

export async function fetchMovie(slug: string) {
  return withFallback(`/movies/${slug}`, async () => {
    const movie = await getMovieBySlug(slug);
    if (!movie) throw new ApiClientError(404, 'Movie not found');
    const mapped = mapMovie(movie);
    mapped.cast = movie.cast.map((c) => {
      const person = mockPeople.find((p) => p.id === c.personId);
      return {
        character: c.character,
        person: {
          slug: person?.slug ?? c.personId,
          nameEn: person?.name ?? c.personId,
          nameKn: person?.kannadaName,
          portraitUrl: person?.portrait ?? null,
        },
      };
    });
    mapped.crew = movie.crew.map((c) => {
      const person = mockPeople.find((p) => p.id === c.personId);
      return {
        credit: c.crewRole,
        role: c.crewRole,
        person: {
          slug: person?.slug ?? c.personId,
          nameEn: person?.name ?? c.personId,
          nameKn: person?.kannadaName,
        },
      };
    });
    return { data: mapped };
  });
}

export async function fetchPeople(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return withFallback(`/people${q ? `?${q}` : ''}`, async () => {
    let list = await getPeople(
      params.profession
        ? (params.profession.toLowerCase().replaceAll('_', '-') as never)
        : undefined,
    );
    const mapped = list.map((p) => ({
      id: p.id,
      slug: p.slug,
      nameEn: p.name,
      nameKn: p.kannadaName,
      portraitUrl: p.portrait,
      roles: [{ profession: p.profession.toUpperCase().replaceAll('-', '_') }],
    }));
    return paginate(mapped, Number(params.page ?? 1), Number(params.pageSize ?? 20));
  });
}

export async function fetchPerson(slug: string) {
  return withFallback(`/people/${slug}`, async () => {
    const person = await getPersonBySlug(slug);
    if (!person) throw new ApiClientError(404, 'Person not found');
    return {
      data: {
        slug: person.slug,
        nameEn: person.name,
        nameKn: person.kannadaName,
        bioEn: person.bio,
        bioKn: person.bio,
        portraitUrl: person.portrait,
        roles: [{ profession: person.profession.toUpperCase().replaceAll('-', '_') }],
        castCredits: person.filmography.map((id) => {
          const movie = mockMovies.find((m) => m.id === id);
          return movie
            ? {
                character: null,
                movie: {
                  slug: movie.slug,
                  titleEn: movie.title,
                  titleKn: movie.kannadaTitle,
                  posterUrl: movie.poster,
                },
              }
            : null;
        }).filter(Boolean),
        crewCredits: [],
        galleryImages: [],
      },
    };
  });
}

export async function fetchNews(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return withFallback(`/news${q ? `?${q}` : ''}`, async () => {
    const result = await getNews({
      category: params.category?.toLowerCase().replaceAll('_', '-') as never,
      query: params.q,
    });
    const mapped = result.items.map((a) => ({
      id: a.id,
      slug: a.slug,
      headlineEn: a.title,
      headlineKn: a.title,
      summaryEn: a.excerpt,
      imageUrl: a.image,
      category: a.category.toUpperCase(),
      publishedAt: a.publishedAt,
    }));
    return paginate(mapped, Number(params.page ?? 1), Number(params.pageSize ?? 20));
  });
}

export async function fetchNewsFeed(limit = 12) {
  return withFallback(`/news/feed?limit=${limit}`, async () => {
    const items = await getLatestNews(limit);
    return {
      data: items.map((n) => ({
        id: n.id,
        title: n.title,
        link: `/news/${n.slug}`,
        publishedAt: n.publishedAt ?? null,
        source: 'Chitrapata',
        imageUrl: n.image ?? null,
        summary: n.excerpt ?? null,
      })),
      meta: { source: 'fallback', cachedAt: null as string | null, count: items.length },
    };
  });
}

export async function fetchNewsArticle(slug: string) {
  return withFallback(`/news/${slug}`, async () => {
    const article = await getNewsBySlug(slug);
    if (!article) throw new ApiClientError(404, 'Article not found');
    return {
      data: {
        slug: article.slug,
        headlineEn: article.title,
        headlineKn: article.title,
        summaryEn: article.excerpt,
        bodyEn: article.body,
        bodyKn: article.body,
        imageUrl: article.image,
        category: article.category.toUpperCase(),
        publishedAt: article.publishedAt,
        source: { name: article.author },
        sourceUrl: null,
        movie: null,
        people: [],
      },
    };
  });
}

export async function fetchGalleries(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return withFallback(`/gallery${q ? `?${q}` : ''}`, async () => {
    const images = await getGalleryImages();
    const byMovie = new Map<string, typeof images>();
    for (const img of images) {
      const key = img.movieId ?? 'archive';
      const list = byMovie.get(key) ?? [];
      list.push(img);
      byMovie.set(key, list);
    }
    const data = [...byMovie.entries()].map(([key, imgs]) => {
      const movie = mockMovies.find((m) => m.id === key);
      return {
        id: key,
        slug: movie?.slug ?? 'bts-archive',
        titleEn: movie ? `${movie.title} gallery` : 'Behind the Scenes Archive',
        titleKn: movie?.kannadaTitle ?? 'ಹಿಂದಿನ ದೃಶ್ಯಗಳು',
        coverUrl: imgs[0]?.src,
        category: 'MOVIES',
        _count: { images: imgs.length },
      };
    });
    return paginate(data, Number(params.page ?? 1), Number(params.pageSize ?? 20));
  });
}

export async function fetchGallery(slug: string) {
  return withFallback(`/gallery/${slug}`, async () => {
    const movie = mockMovies.find((m) => m.slug === slug);
    const images = await getGalleryImages({ movieSlug: slug });
    return {
      data: {
        slug,
        titleEn: movie ? `${movie.title} gallery` : slug,
        titleKn: movie?.kannadaTitle,
        images: images.map((img) => ({
          id: img.id,
          src: img.src,
          captionEn: img.caption,
          credit: img.photographer,
        })),
      },
    };
  });
}

export async function fetchCalendar(month?: string) {
  const qs = month ? `?month=${month}` : '';
  // Live API only — never fall back to mock cinema events
  return apiGet<{ data: unknown[]; meta?: { month?: string } }>(`/calendar${qs}`);
}

export async function fetchSearch(q: string) {
  return withFallback(`/search?q=${encodeURIComponent(q)}`, async () => {
    const results = await searchAll(q);
    return {
      data: {
        movies: results.movies.map((m) => ({ slug: m.slug, titleEn: m.title, titleKn: m.kannadaTitle })),
        people: results.people.map((p) => ({ slug: p.slug, nameEn: p.name, nameKn: p.kannadaName })),
        news: results.news.map((n) => ({ slug: n.slug, headlineEn: n.title, headlineKn: n.title })),
        gallery: [],
        filmmaking: [],
      },
      query: q,
    };
  });
}

export async function fetchReleasedToday() {
  return withFallback('/movies/released-today', async () => ({ data: [] as ReturnType<typeof mapMovie>[] }));
}

export async function fetchRunningToday(city?: string) {
  const qs = city ? `?city=${encodeURIComponent(city)}` : '';
  return withFallback(`/movies/running-today${qs}`, async () => ({ data: [] as unknown[] }));
}

export async function fetchUpcomingReleases() {
  return withFallback('/movies/upcoming', async () => {
    const upcoming = await getUpcoming();
    return { data: upcoming.map(mapMovie), groups: { thisWeek: [], nextWeek: [], thisMonth: [], nextMonth: [], later: [] } };
  });
}

export async function fetchRecentlyReleased() {
  return withFallback('/movies/recently-released', async () => ({ data: [] as ReturnType<typeof mapMovie>[] }));
}

export async function fetchTheatreCities() {
  return withFallback('/theatres/cities', async () => ({
    data: [
      { slug: 'bengaluru', nameEn: 'Bengaluru', nameKn: 'ಬೆಂಗಳೂರು' },
      { slug: 'mysuru', nameEn: 'Mysuru', nameKn: 'ಮೈಸೂರು' },
    ],
  }));
}

const mockScripts = [
  {
    id: 'script-belagu-screenplay',
    slug: 'belagu-screenplay',
    titleEn: 'Belagu — Screenplay',
    titleKn: 'ಬೆಳಗು — ಚಿತ್ರಕಥೆ',
    summaryEn: 'Full demo screenplay for Belagu. Placeholder PDF for the archive viewer.',
    summaryKn: 'ಬೆಳಗು ಚಿತ್ರದ ಡೆಮೊ ಚಿತ್ರಕಥೆ. ಪಿಡಿಎಫ್ ವೀಕ್ಷಕಕ್ಕಾಗಿ ಮಾದರಿ ದಾಖಲೆ.',
    pdfUrl: '/scripts/belagu-screenplay.pdf',
    type: 'SCREENPLAY',
    pageCount: 112,
    year: 2024,
    writers: 'Demo Writers Room',
    featured: true,
    movie: { slug: 'belagu', titleEn: 'Belagu', titleKn: 'ಬೆಳಗು', posterUrl: null as string | null, year: 2024 },
  },
  {
    id: 'script-belagu-dialogue',
    slug: 'belagu-dialogue',
    titleEn: 'Belagu — Dialogue Continuity',
    titleKn: 'ಬೆಳಗು — ಸಂಭಾಷಣೆ',
    summaryEn: 'Selected dialogue continuity pages from the Belagu draft.',
    summaryKn: 'ಬೆಳಗು ಕರಡಿನಿಂದ ಆಯ್ದ ಸಂಭಾಷಣೆ ಪುಟಗಳು.',
    pdfUrl: '/scripts/belagu-dialogue.pdf',
    type: 'DIALOGUE',
    pageCount: 48,
    year: 2024,
    writers: 'Demo Dialogue Team',
    featured: false,
    movie: { slug: 'belagu', titleEn: 'Belagu', titleKn: 'ಬೆಳಗು', posterUrl: null as string | null, year: 2024 },
  },
  {
    id: 'script-kaveri-treatment',
    slug: 'kaveri-nadi-treatment',
    titleEn: 'Kaveri Nadi — Treatment',
    titleKn: 'ಕಾವೇರಿ ನದಿ — ಟ್ರೀಟ್‌ಮೆಂಟ್',
    summaryEn: 'Story treatment sample for browsing the Scripts catalogue.',
    summaryKn: 'ಸ್ಕ್ರಿಪ್ಟ್ ಸಂಗ್ರಹ ವೀಕ್ಷಿಸಲು ಕಥಾ ಟ್ರೀಟ್‌ಮೆಂಟ್ ಮಾದರಿ.',
    pdfUrl: '/scripts/kaveri-nadi-treatment.pdf',
    type: 'TREATMENT',
    pageCount: 24,
    year: 2023,
    writers: 'Archive Contributor',
    featured: false,
    movie: null,
  },
  {
    id: 'script-anthology-synopsis',
    slug: 'sandalwood-anthology-synopsis',
    titleEn: 'Sandalwood Anthology — Synopsis',
    titleKn: 'ಸ್ಯಾಂಡಲ್‌ವುಡ್ ಸಂಕಲನ — ಸಾರಾಂಶ',
    summaryEn: 'Short synopsis booklet illustrating multi-film catalogue entries.',
    summaryKn: 'ಬಹು ಚಿತ್ರಗಳ ಸ್ಕ್ರಿಪ್ಟ್ ಪಟ್ಟಿಗೆ ಉದಾಹರಣೆಯಾದ ಸಣ್ಣ ಸಾರಾಂಶ ಪುಸ್ತಕ.',
    pdfUrl: '/scripts/sandalwood-anthology-synopsis.pdf',
    type: 'SYNOPSIS',
    pageCount: 16,
    year: 2022,
    writers: 'Chitrapata Archive',
    featured: true,
    movie: null,
  },
];

export async function fetchScripts(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const q = qs.toString();
  return withFallback(`/scripts${q ? `?${q}` : ''}`, async () => {
    let items = [...mockScripts];
    if (params.type) items = items.filter((s) => s.type === params.type);
    if (params.q) {
      const needle = params.q.toLowerCase();
      items = items.filter(
        (s) =>
          s.titleEn.toLowerCase().includes(needle) ||
          (s.titleKn ?? '').includes(params.q!) ||
          (s.writers ?? '').toLowerCase().includes(needle),
      );
    }
    items.sort((a, b) => Number(b.featured) - Number(a.featured));
    return paginate(items, Number(params.page ?? 1), Number(params.pageSize ?? 20));
  });
}

export async function fetchScript(slug: string) {
  return withFallback(`/scripts/${slug}`, async () => {
    const script = mockScripts.find((s) => s.slug === slug);
    if (!script) throw new ApiClientError(404, 'Script not found');
    return { data: script };
  });
}

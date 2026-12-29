import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { SectionHeader } from '../components/common/SectionHeader.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { useMovies, useNewsFeed, usePeople } from '../api/hooks.ts';
import { useFilmmakingVideos } from '../api/filmmakingHooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { movieSynopsis, movieTitle } from '../lib/localized.ts';
import { brand, catalogueStatusLabel } from '../lib/labels.ts';
import { container } from '../lib/layout.ts';
import { homeCategoryNav } from '../lib/navigation.ts';
import { useSitePages } from '../lib/sitePages.ts';
import { timeAgo } from '../lib/time.ts';
import { cn } from '../lib/cn.ts';
import { moviePosterUrls, RotatingPoster } from '../components/movies/RotatingPoster.tsx';
import { heroBlurUrl, heroPosterUrl, posterThumbUrl } from '../lib/mediaUrl.ts';

type Movie = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  posters?: { id?: string; url: string; isPrimary?: boolean; sortOrder?: number }[];
  status: string;
  year?: number | null;
  synopsisEn?: string | null;
  synopsisKn?: string | null;
  certification?: string | null;
  runtimeMinutes?: number | null;
  releaseDate?: string | null;
  verifiedReleaseDate?: string | null;
  expectedRelease?: string | null;
};

type Person = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  portraitUrl?: string | null;
  primaryProfession?: string | null;
};

type RssItem = {
  id: string;
  title: string;
  link: string;
  publishedAt: string | null;
  source: string | null;
  imageUrl: string | null;
  summary: string | null;
};

function releaseDateLabel(m: Movie): string | null {
  const raw = m.verifiedReleaseDate || m.releaseDate || m.expectedRelease;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function recentMeta(m: Movie): string {
  return [catalogueStatusLabel(m.status), m.year].filter(Boolean).join(' · ');
}

function PosterCard({
  movie,
  language,
  meta,
}: {
  movie: Movie;
  language: 'kn' | 'en';
  meta?: string;
}) {
  const urls = moviePosterUrls(movie).map((u) => posterThumbUrl(u) ?? u);
  return (
    <Link to={`/movies/${movie.slug}`} className="group block w-[140px] shrink-0 sm:w-[160px]">
      <div className="aspect-2/3 overflow-hidden rounded-lg bg-surface-2 ring-1 ring-border">
        {urls.length > 0 ? (
          <RotatingPoster urls={urls} className="h-full w-full" showDots={urls.length > 1} />
        ) : (
          <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted">
            {movie.titleEn}
          </div>
        )}
      </div>
      <p className="mt-2 line-clamp-1 font-kannada text-sm font-medium group-hover:text-accent">
        {movieTitle(movie, language)}
      </p>
      <p className="line-clamp-1 text-xs text-muted">{movie.titleEn}</p>
      {meta ? <p className="mt-0.5 text-[11px] text-muted">{meta}</p> : null}
    </Link>
  );
}

function MovieRow({
  title,
  href,
  movies,
  loading,
  emptyText,
  language,
  meta,
}: {
  title: string;
  href: string;
  movies: Movie[];
  loading: boolean;
  emptyText: string;
  language: 'kn' | 'en';
  meta: (movie: Movie) => string | null;
}) {
  return (
    <section>
      <SectionHeader title={title} href={href} />
      {loading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-36 shrink-0 rounded-lg" />
          ))}
        </div>
      ) : movies.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
          {movies.map((m) => (
            <li key={m.id}>
              <PosterCard movie={m} language={language} meta={meta(m) ?? undefined} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { pages, isPathEnabled } = useSitePages();
  const categories = homeCategoryNav.filter((item) => isPathEnabled(item.to));
  const recent = useMovies({ sort: 'recent', pageSize: '12' });
  const soon = useMovies({ sort: 'releasing-soon', pageSize: '12' });
  const people = usePeople({ pageSize: '10' });
  const feed = useNewsFeed(8);
  const filmmakingSample = useFilmmakingVideos({ limit: '4', sort: 'recommended' });

  const recentMovies = useMemo(() => (recent.data?.data ?? []) as Movie[], [recent.data?.data]);
  const soonMovies = useMemo(() => (soon.data?.data ?? []) as Movie[], [soon.data?.data]);

  const heroPool = useMemo(() => {
    if (!pages.movies) return [];
    const seen = new Set<string>();
    return [...recentMovies, ...soonMovies]
      .filter((m) => {
        if (seen.has(m.id) || moviePosterUrls(m).length === 0) return false;
        seen.add(m.id);
        return true;
      })
      .slice(0, 12);
  }, [pages.movies, recentMovies, soonMovies]);

  const [heroIndex, setHeroIndex] = useState(0);
  useEffect(() => {
    setHeroIndex(0);
  }, [heroPool[0]?.id]);

  const hero = heroPool[heroIndex] ?? heroPool[0];
  const heroBg = hero ? heroBlurUrl(hero) : null;
  const heroPoster = hero ? heroPosterUrl(hero) : null;

  const peopleItems = (people.data?.data ?? []) as Person[];
  const newsItems = (feed.data?.data ?? []) as RssItem[];

  const synopsis = hero ? movieSynopsis(hero, language) : null;

  return (
    <>
      <Seo
        title={`${brand.latin} — ${brand.name}`}
        description={`${brand.taglineLatin} / ${brand.tagline}`}
        path="/"
      />

      {/* Hero — blurred full portrait/backdrop behind a sharp poster */}
      <section className="relative min-h-[78vh] overflow-hidden lg:min-h-[88vh]">
        <div className="absolute inset-0 overflow-hidden bg-[#0a0a0a]">
          {heroBg ? (
            <img
              key={`bg-${hero?.id}-${heroBg}`}
              src={heroBg}
              alt=""
              aria-hidden
              fetchPriority="high"
              decoding="async"
              className="hero-banner-img hero-bg-blur absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <img
              src="/images/kannada-cinema-collage-hero.png"
              alt=""
              aria-hidden
              className="hero-banner-img hero-bg-blur absolute inset-0 h-full w-full object-cover"
            />
          )}
        </div>
        <div className="absolute inset-0 hero-scrim" />
        <div className="absolute inset-0 hero-scrim-bottom" />

        <div
          className={`relative ${container} flex min-h-[78vh] flex-col justify-end gap-8 pb-10 pt-24 lg:min-h-[88vh] lg:flex-row lg:items-end lg:justify-between lg:gap-10 lg:pb-16`}
        >
          <div className="flex min-w-0 flex-1 flex-col items-center gap-8 sm:flex-row sm:items-end sm:gap-10">
            {heroPoster ? (
              <div className="hero-poster-frame w-[200px] shrink-0 overflow-hidden rounded-xl sm:w-[240px] lg:w-[280px]">
                <img
                  key={`poster-${hero?.id}-${heroPoster}`}
                  src={heroPoster}
                  alt={hero ? movieTitle(hero, language) : ''}
                  fetchPriority="high"
                  decoding="async"
                  className="hero-banner-img aspect-2/3 w-full object-cover"
                />
              </div>
            ) : null}

            <div className="min-w-0 max-w-xl flex-1 text-center sm:pb-1 sm:text-left">
              <span className="inline-flex rounded bg-cinema px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                Kannada Cinema
              </span>
              <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
                {hero ? movieTitle(hero, language) : brand.latin}
              </h1>
              {hero ? (
                <p className="mt-3 text-sm font-medium text-white/70 sm:text-base">
                  {[hero.year, hero.certification || 'UA'].filter(Boolean).join(' · ')}
                </p>
              ) : null}
              {synopsis ? (
                <p className="mt-4 line-clamp-3 text-base leading-relaxed text-white/85 sm:text-lg">
                  {synopsis}
                </p>
              ) : (
                <p className="mt-4 text-base text-white/70">{brand.taglineLatin}</p>
              )}
              <div className="mt-7 flex flex-wrap justify-center gap-3 sm:justify-start">
                {hero ? (
                  <>
                    <Link to={`/movies/${hero.slug}`} className="btn-gold text-base font-bold px-6 py-3">
                      <Play size={18} fill="currentColor" /> Watch Trailer
                    </Link>
                    <Link to={`/movies/${hero.slug}`} className="btn-outline text-base font-semibold px-6 py-3">
                      View Details
                    </Link>
                  </>
                ) : pages.movies ? (
                  <Link to="/movies" className="btn-gold text-base font-bold">
                    Browse Movies
                  </Link>
                ) : null}
              </div>
            </div>
          </div>

          {heroPool.length > 1 ? (
            <div className="w-full shrink-0 lg:w-[6.5rem]">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 lg:text-right">
                Next
              </p>
              <ul
                className="flex max-w-full gap-2.5 overflow-x-auto pb-1 scrollbar-hide lg:max-h-[28rem] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0 lg:pr-1"
                role="listbox"
                aria-label="Featured movies"
              >
                {heroPool.map((m, i) => {
                  const active = m.id === hero?.id;
                  return (
                    <li key={m.id} className="shrink-0">
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => setHeroIndex(i)}
                        className={cn(
                          'block w-[5.5rem] overflow-hidden rounded-md transition duration-200 lg:w-full',
                          active
                            ? 'ring-2 ring-accent shadow-[0_0_0_1px_rgba(212,175,55,0.5),0_8px_24px_-8px_rgba(212,175,55,0.55)] scale-[1.02]'
                            : 'ring-1 ring-white/15 opacity-80 hover:opacity-100 hover:ring-white/40',
                        )}
                      >
                        <div className="aspect-2/3 bg-surface-2">
                          {(() => {
                            const thumb =
                              posterThumbUrl(moviePosterUrls(m)[0] ?? m.posterUrl) ||
                              posterThumbUrl(m.backdropUrl);
                            return thumb ? (
                              <img
                                src={thumb}
                                alt={movieTitle(m, language)}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center px-1 text-[10px] text-muted">
                                {m.titleEn}
                              </div>
                            );
                          })()}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {/* Category strip */}
      {categories.length > 0 ? (
      <section className="border-y border-border bg-surface">
        <ul className={`${container} flex gap-1 overflow-x-auto py-3 scrollbar-hide sm:justify-between sm:gap-2`}>
          {categories.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.label} className="shrink-0">
                <Link
                  to={item.to}
                  className="flex min-w-[72px] flex-col items-center gap-1.5 rounded-lg px-3 py-2 text-muted transition hover:bg-surface-2 hover:text-accent"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-2 text-accent">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      ) : null}

      <div className={`${container} space-y-14 py-10 sm:py-14`}>
        {pages.movies ? (
        <>
        <MovieRow
          title={t('home.releasingSoon')}
          href="/movies?status=UPCOMING"
          movies={soonMovies}
          loading={soon.isLoading}
          emptyText={soon.isError ? t('common.error') : t('home.noReleasingSoon')}
          language={language}
          meta={releaseDateLabel}
        />

        <MovieRow
          title={t('home.recentlyAdded')}
          href="/movies"
          movies={recentMovies}
          loading={recent.isLoading}
          emptyText={recent.isError ? t('common.error') : t('common.empty')}
          language={language}
          meta={recentMeta}
        />
        </>
        ) : null}

        {/* Latest News — full width */}
        {pages.news ? (
        <section>
          <SectionHeader title={t('home.latestNews', { defaultValue: 'Latest News' })} href="/news" />
          {feed.isLoading ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-lg" />
              ))}
            </ul>
          ) : newsItems.length === 0 ? (
            <p className="text-sm text-muted">No live headlines right now. Check back soon.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {newsItems.slice(0, 6).map((item) => {
                const external = /^https?:\/\//i.test(item.link);
                const body = (
                  <>
                    <div className="h-16 w-24 shrink-0 overflow-hidden rounded-md bg-surface-2">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-muted">NEWS</div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium leading-snug text-text">{item.title}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {[item.source, timeAgo(item.publishedAt)].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </>
                );
                return (
                  <li key={item.id}>
                    {external ? (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="flex gap-3 rounded-xl border border-border bg-surface p-3 transition hover:border-accent/40"
                      >
                        {body}
                      </a>
                    ) : (
                      <Link
                        to={item.link}
                        className="flex gap-3 rounded-xl border border-border bg-surface p-3 transition hover:border-accent/40"
                      >
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        ) : null}

        {/* Learn Filmmaking */}
        {pages.filmmaking ? (
        <section>
          <SectionHeader
            title="Learn Filmmaking"
            href="/filmmaking"
            linkLabel="Explore Filmmaking"
          />
          <p className="mb-5 max-w-2xl text-sm text-muted sm:text-base">
            Master the craft of cinema with curated tutorials and masterclasses for aspiring
            filmmakers.
          </p>
          {filmmakingSample.isLoading ? (
            <div className="flex gap-4 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-40 w-56 shrink-0 rounded-lg" />
              ))}
            </div>
          ) : (filmmakingSample.data?.data?.items?.length ?? 0) === 0 ? (
            <Link
              to="/filmmaking"
              className="inline-flex rounded-xl border border-border bg-surface px-5 py-4 text-sm text-accent hover:border-accent/50"
            >
              Explore Filmmaking →
            </Link>
          ) : (
            <ul className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
              {(filmmakingSample.data?.data?.items ?? []).map((v) => (
                <li key={v.id} className="w-56 shrink-0">
                  <Link
                    to={`/filmmaking/video/${v.slug}`}
                    className="group block overflow-hidden rounded-xl border border-border bg-surface transition hover:border-accent/40"
                  >
                    <div className="aspect-video bg-surface-2">
                      {v.thumbnailUrl ? (
                        <img
                          src={v.thumbnailUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-sm font-medium group-hover:text-accent">
                        {v.title}
                      </p>
                      <p className="mt-1 truncate text-[11px] text-muted">
                        {[v.channelName, v.departments[0]?.nameEn].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        ) : null}

        {/* People */}
        {pages.people ? (
        <section>
          <SectionHeader title={t('home.people', { defaultValue: 'Gallery' })} href="/people" />
          <ul className="flex gap-5 overflow-x-auto pb-2 scrollbar-hide">
            {peopleItems.map((p) => (
              <li key={p.id} className="w-24 shrink-0 text-center sm:w-28">
                <Link to={`/people/${p.slug}`} className="group block">
                  <div className="mx-auto aspect-square overflow-hidden rounded-full bg-surface-2 ring-2 ring-border transition group-hover:ring-accent">
                    {p.portraitUrl ? (
                      <img src={p.portraitUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : null}
                  </div>
                  <p className="mt-2 truncate text-sm font-medium group-hover:text-accent">
                    {language === 'kn' ? p.nameKn || p.nameEn : p.nameEn}
                  </p>
                  <p className="truncate text-[11px] text-muted">{p.primaryProfession || 'Artist'}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        ) : null}

        {/* Timeline */}
        {pages.movies ? (
        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-xl font-bold tracking-tight">Kannada Cinema Timeline</h2>
          <p className="mt-2 text-sm text-muted">From 1934 talkies to today’s Sandalwood — browse the full film collection by era.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {['1930s', '1950s', '1970s', '1990s', '2010s', '2020s'].map((era) => {
              const start = Number(era.slice(0, 4));
              return (
                <Link
                  key={era}
                  to={`/movies?yearFrom=${start}&yearTo=${start + 9}`}
                  className="rounded-full border border-border px-3 py-1 text-xs text-muted hover:border-accent hover:text-accent"
                >
                  {era}
                </Link>
              );
            })}
          </div>
          {pages.calendar ? (
            <Link to="/calendar" className="mt-4 inline-block text-sm text-accent hover:underline">
              Explore Timeline →
            </Link>
          ) : null}
        </section>
        ) : null}
      </div>
    </>
  );
}

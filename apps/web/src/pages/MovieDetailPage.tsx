import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useMovie } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { movieSynopsis, movieTitle } from '../lib/localized.ts';
import { container } from '../lib/layout.ts';
import { moviePosterUrls, RotatingPoster } from '../components/movies/RotatingPoster.tsx';
import { AdminEditLink } from '../components/auth/AdminEditControls.tsx';

type MovieDetail = {
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  synopsisEn?: string | null;
  synopsisKn?: string | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  posters?: { id?: string; url: string; isPrimary?: boolean; sortOrder?: number }[];
  status: string;
  year?: number | null;
  releaseDate?: string | null;
  verifiedReleaseDate?: string | null;
  runtimeMinutes?: number | null;
  certification?: string | null;
  genres?: { genre: { nameEn: string; nameKn?: string | null } }[];
  cast?: {
    character?: string | null;
    person: {
      slug: string;
      nameEn: string;
      nameKn?: string | null;
      portraitUrl?: string | null;
    };
  }[];
  crew?: {
    credit?: string | null;
    role: string;
    person: { slug: string; nameEn: string; nameKn?: string | null };
  }[];
  timeline?: { status: string; completed: boolean }[];
  galleryImages?: { id: string; src: string; captionEn?: string | null }[];
  news?: { slug: string; headlineEn: string; headlineKn?: string | null }[];
  videos?: {
    titleEn: string;
    url: string;
    type: string;
    reviewStatus?: string | null;
    thumbnailUrl?: string | null;
  }[];
};

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      return (
        u.searchParams.get('v') ||
        u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ||
        null
      );
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Promo videos in display order; the first one available is the main play button. */
const PROMO_VIDEOS = [
  { type: 'TRAILER', label: 'movies.trailer', watch: 'movies.watchTrailer' },
  { type: 'TEASER', label: 'movies.teaser', watch: 'movies.watchTeaser' },
  {
    type: 'TITLE_ANNOUNCEMENT',
    label: 'movies.titleAnnouncement',
    watch: 'movies.watchTitleAnnouncement',
  },
] as const;

export default function MovieDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data, isLoading, isError, refetch } = useMovie(slug);
  const movie = data?.data as MovieDetail | undefined;
  const [openPromo, setOpenPromo] = useState<string | null>(null);
  const [fullMovieOpen, setFullMovieOpen] = useState(false);
  const titleId = useId();
  const fullMovieTitleId = useId();
  const posterUrls = movie ? moviePosterUrls(movie) : [];

  useEffect(() => {
    if (!openPromo && !fullMovieOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPromo(null);
        setFullMovieOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [openPromo, fullMovieOpen]);

  if (isLoading) {
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !movie) {
    return (
      <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
    );
  }

  const title = movieTitle(movie, language);
  const synopsis = movieSynopsis(movie, language);
  const promos = PROMO_VIDEOS.flatMap((kind) => {
    for (const video of movie.videos ?? []) {
      if (video.type !== kind.type) continue;
      if (video.reviewStatus && video.reviewStatus !== 'APPROVED') continue;
      const youtubeId = youtubeIdFromUrl(video.url);
      if (youtubeId) return [{ ...kind, video, youtubeId }];
    }
    return [];
  });
  const mainPromo = promos[0];
  const activePromo = promos.find((p) => p.type === openPromo);
  const fullMovie =
    movie.videos?.find(
      (v) =>
        v.type === 'FULL_MOVIE' &&
        (!v.reviewStatus || v.reviewStatus === 'APPROVED') &&
        youtubeIdFromUrl(v.url),
    ) ?? null;
  const fullMovieId = fullMovie ? youtubeIdFromUrl(fullMovie.url) : null;
  const playPromo = (type: string) => {
    setFullMovieOpen(false);
    setOpenPromo(type);
  };
  const openFullMovie = () => {
    if (fullMovieId) {
      setOpenPromo(null);
      setFullMovieOpen(true);
    }
  };
  const statusLabel = ['RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED'].includes(
    String(movie.status).toUpperCase(),
  )
    ? 'Released'
    : 'Upcoming';
  const releaseMeta = (() => {
    const raw = movie.verifiedReleaseDate || movie.releaseDate;
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        const months = [
          'JAN',
          'FEB',
          'MAR',
          'APR',
          'MAY',
          'JUN',
          'JUL',
          'AUG',
          'SEPT',
          'OCT',
          'NOV',
          'DEC',
        ];
        return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      }
    }
    return movie.year ? String(movie.year) : null;
  })();

  return (
    <>
      <Seo
        title={`${title} | ಚಿತ್ರಪಟ`}
        description={synopsis ?? undefined}
        path={`/movies/${movie.slug}`}
        image={posterUrls[0] ?? movie.posterUrl ?? undefined}
      />
      <section className="relative overflow-hidden">
        {movie.backdropUrl ? (
          <img
            src={movie.backdropUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-bg/70 via-bg/90 to-bg" />
        <div
          className={`${container} relative flex flex-col gap-6 pb-10 pt-6 md:flex-row md:items-start md:gap-10 md:pt-8`}
        >
          <div className="mx-auto w-40 shrink-0 sm:mx-0 md:w-52">
            <div className="relative aspect-2/3 overflow-hidden rounded-xl shadow-[0_20px_50px_-20px_rgba(20,36,28,0.55)] ring-1 ring-border/60">
              {posterUrls.length > 0 ? (
                <RotatingPoster urls={posterUrls} className="h-full w-full" eager showDots={posterUrls.length > 1} />
              ) : (
                <div className="h-full w-full bg-surface-2" />
              )}
              {mainPromo ? (
                <button
                  type="button"
                  onClick={() => playPromo(mainPromo.type)}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 transition hover:bg-black/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  aria-label={t(mainPromo.watch)}
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-[#14241c] shadow-lg ring-4 ring-white/30">
                    <svg viewBox="0 0 24 24" className="ml-0.5 h-7 w-7 fill-current" aria-hidden>
                      <path d="M8 5.14v13.72L19 12 8 5.14z" />
                    </svg>
                  </span>
                </button>
              ) : null}
            </div>
            {posterUrls.length > 1 ? (
              <ul className="mt-3 flex gap-1.5 overflow-x-auto scrollbar-hide pb-1">
                {posterUrls.map((url, i) => (
                  <li key={`${url}-${i}`} className="w-10 shrink-0 sm:w-11">
                    <img
                      src={url}
                      alt=""
                      className="aspect-2/3 w-full rounded-md object-cover ring-1 ring-border/60"
                    />
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-3 space-y-2">
              {promos.length > 0 ? (
                promos.map((p, i) => (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => playPromo(p.type)}
                    className={
                      i === 0
                        ? 'w-full rounded-lg border border-accent/50 bg-accent/15 px-3 py-2 text-sm font-semibold text-text transition hover:bg-accent/25'
                        : 'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text transition hover:border-accent/50'
                    }
                  >
                    {t(p.watch)}
                  </button>
                ))
              ) : (
                <p className="text-center text-xs text-muted">{t('movies.noTrailer')}</p>
              )}
              {fullMovieId ? (
                <button
                  type="button"
                  onClick={openFullMovie}
                  className="w-full rounded-lg border border-cinema/50 bg-cinema/15 px-3 py-2 text-sm font-semibold text-text transition hover:bg-cinema/25"
                >
                  {t('movies.watchFullMovie')}
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-w-0 flex-1 md:pt-1">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">
              {statusLabel}
              {releaseMeta ? ` · ${releaseMeta}` : ''}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl md:text-5xl">
                <span className="font-kannada">{title}</span>
              </h1>
              <AdminEditLink to={`/admin/movies/${movie.slug}`} label="Edit" />
            </div>
            <p className="mt-2 text-sm text-muted sm:text-base">
              {[
                movie.certification,
                movie.runtimeMinutes ? `${movie.runtimeMinutes} min` : null,
                movie.releaseDate?.slice(0, 10),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="mt-1.5 text-sm text-muted">
              {movie.genres
                ?.map((g) => (language === 'kn' ? g.genre.nameKn || g.genre.nameEn : g.genre.nameEn))
                .join(' · ')}
            </p>

            <div className="mt-5 max-w-2xl">
              {synopsis ? (
                <>
                  <h2 className="font-kannada text-lg font-semibold sm:text-xl">{t('movies.overview')}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">{synopsis}</p>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className={`${container} space-y-14 py-12`}>
        <section>
          <h2 className="font-kannada text-2xl">Production status</h2>
          <ol className="mt-6 flex gap-3 overflow-x-auto scrollbar-hide pb-2">
            {(movie.timeline ?? []).map((item) => (
              <li
                key={item.status}
                className={`min-w-[140px] rounded-xl border px-4 py-3 text-sm ${
                  item.completed
                    ? 'border-accent/60 bg-accent/10 text-text'
                    : 'border-border text-muted'
                }`}
              >
                {item.status.replaceAll('_', ' ')}
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="font-kannada text-2xl">Cast</h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {(movie.cast ?? []).map((c) => {
              const name =
                language === 'kn' ? c.person.nameKn || c.person.nameEn : c.person.nameEn;
              return (
                <li key={c.person.slug}>
                  <Link
                    to={`/people/${c.person.slug}`}
                    className="group block overflow-hidden rounded-xl border border-border bg-surface transition hover:border-accent/50"
                  >
                    <div className="aspect-3/4 bg-surface-2">
                      {c.person.portraitUrl ? (
                        <img
                          src={c.person.portraitUrl}
                          alt={name}
                          loading="lazy"
                          className="h-full w-full object-cover object-top transition group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wider text-muted">
                          No photo
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="truncate font-medium group-hover:text-accent">{name}</p>
                      <p className="mt-1 truncate text-[11px] text-muted">{c.character || '—'}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2 className="font-kannada text-2xl">Crew</h2>
          <ul className="mt-4 divide-y divide-border">
            {(movie.crew ?? []).map((c) => (
              <li key={`${c.person.slug}-${c.role}`} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <Link to={`/people/${c.person.slug}`} className="min-w-0 break-words font-kannada hover:text-accent">
                  {language === 'kn' ? c.person.nameKn || c.person.nameEn : c.person.nameEn}
                </Link>
                <span className="shrink-0 text-muted">{c.credit || c.role}</span>
              </li>
            ))}
          </ul>
        </section>

        {(movie.news?.length ?? 0) > 0 ? (
          <section>
            <h2 className="font-kannada text-2xl">Latest updates</h2>
            <ul className="mt-4 space-y-3">
              {movie.news!.map((n) => (
                <li key={n.slug}>
                  <Link to={`/news/${n.slug}`} className="font-kannada hover:text-accent">
                    {language === 'kn' ? n.headlineKn || n.headlineEn : n.headlineEn}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {(movie.galleryImages?.length ?? 0) > 0 ? (
          <section>
            <h2 className="font-kannada text-2xl">Gallery</h2>
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {movie.galleryImages!.slice(0, 8).map((img) => (
                <img
                  key={img.id}
                  src={img.src}
                  alt={img.captionEn ?? ''}
                  loading="lazy"
                  className="aspect-3/4 rounded-xl object-cover"
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {activePromo ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={() => setOpenPromo(null)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-xl bg-bg shadow-2xl ring-1 ring-border sm:max-w-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3">
              <h2 id={titleId} className="min-w-0 truncate text-sm font-semibold sm:text-base">
                <span className="font-kannada">{t(activePromo.label)}</span>
              </h2>
              <button
                type="button"
                onClick={() => setOpenPromo(null)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-surface-2 hover:text-text"
              >
                {t('movies.closeTrailer')}
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                title={activePromo.video.titleEn || t(activePromo.label)}
                src={`https://www.youtube.com/embed/${activePromo.youtubeId}?autoplay=1&rel=0`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2.5 text-sm sm:px-4">
              <a
                href={activePromo.video.url}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                {t('movies.watchOnYoutube')}
              </a>
              {promos.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  {promos.map((p) => (
                    <button
                      key={p.type}
                      type="button"
                      aria-pressed={p.type === activePromo.type}
                      onClick={() => setOpenPromo(p.type)}
                      className={`rounded-full border px-2.5 py-1 text-xs transition ${
                        p.type === activePromo.type
                          ? 'border-accent bg-accent font-semibold text-[#14241c]'
                          : 'border-border text-muted hover:border-accent/50'
                      }`}
                    >
                      {t(p.label)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {fullMovieOpen && fullMovieId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={fullMovieTitleId}
          onClick={() => setFullMovieOpen(false)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-xl bg-bg shadow-2xl ring-1 ring-border sm:max-w-3xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3">
              <h2 id={fullMovieTitleId} className="min-w-0 truncate text-sm font-semibold sm:text-base">
                <span className="font-kannada">{t('movies.fullMovie')}</span>
              </h2>
              <button
                type="button"
                onClick={() => setFullMovieOpen(false)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-surface-2 hover:text-text"
              >
                {t('movies.closeTrailer')}
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                title={fullMovie?.titleEn ?? t('movies.fullMovie')}
                src={`https://www.youtube.com/embed/${fullMovieId}?autoplay=1&rel=0`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            {fullMovie?.url ? (
              <p className="border-t border-border px-3 py-2.5 text-sm sm:px-4">
                <a
                  href={fullMovie.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  {t('movies.watchOnYoutube')}
                </a>
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

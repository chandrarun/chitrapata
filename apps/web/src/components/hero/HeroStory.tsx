import { ArrowRight, Play, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonStyles } from '../common/Button.tsx';
import { Badge } from '../common/Badge.tsx';
import { Skeleton } from '../common/Skeleton.tsx';
import { EditorialLabels } from '../news/NewsCard.tsx';
import { MovieStatus } from '../movies/MovieStatus.tsx';
import { formatDate, formatRelative } from '../../lib/format.ts';
import { brand, getNewsCategoryLabel } from '../../lib/labels.ts';
import type { Movie, NewsArticle } from '../../types/index.ts';

export interface HeroStoryProps {
  story: Movie | NewsArticle | null;
  loading?: boolean;
}

function isMovie(story: Movie | NewsArticle): story is Movie {
  return 'poster' in story;
}

function firstSentence(text: string): string {
  const match = /^[^.!?]+[.!?]/.exec(text.trim());
  return match ? match[0] : text;
}

function movieMeta(movie: Movie): string {
  return [
    movie.genre.join(' · '),
    movie.runtimeMinutes ? `${movie.runtimeMinutes} ನಿಮಿಷ` : null,
    movie.releaseDate ? formatDate(movie.releaseDate) : movie.expectedRelease,
  ]
    .filter(Boolean)
    .join('  ·  ');
}

export function HeroStory({ story, loading = false }: HeroStoryProps) {
  if (loading || !story) {
    return (
      <section aria-label="ಮುಖ್ಯ ಕಥೆ" className="relative min-h-[70svh] w-full">
        <Skeleton className="absolute inset-0 rounded-none" />
        <div className="relative mx-auto flex min-h-[70svh] w-full max-w-7xl flex-col justify-end gap-4 px-5 pb-16 sm:px-8">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-12 w-full max-w-2xl" />
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-11 w-56 rounded-full" />
        </div>
      </section>
    );
  }

  const movie = isMovie(story) ? story : null;
  const article = isMovie(story) ? null : story;

  const background = movie ? (movie.backdrop ?? movie.poster) : article?.image;
  const headline = movie ? (movie.kannadaTitle ?? movie.title) : (article?.title ?? '');
  const support = movie
    ? (movie.kannadaSynopsis ?? firstSentence(movie.synopsis))
    : (article?.excerpt ?? '');
  const primaryHref = movie ? `/movies/${movie.slug}` : `/news/${article?.slug ?? ''}`;

  return (
    <section aria-label="ಮುಖ್ಯ ಕಥೆ" className="relative isolate w-full overflow-hidden">
      <div className="absolute inset-0 -z-10">
        {background ? (
          <img
            src={background}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            className="h-full w-full object-cover object-center"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/75 to-bg/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/55 to-transparent" />
      </div>

      <div className="mx-auto flex min-h-[86svh] w-full max-w-7xl flex-col justify-end px-5 pt-24 pb-14 sm:px-8 sm:pb-20">
        <div className="cinematic-rise max-w-3xl">
          <p className="font-kannada text-sm tracking-[0.2em] text-accent">
            {brand.name}
            <span className="mx-2.5 text-muted/60" aria-hidden="true">
              /
            </span>
            <span className="font-sans text-[11px] tracking-[0.3em] text-muted uppercase">
              {brand.latin}
            </span>
          </p>
          <p className="mt-3 max-w-md font-kannada text-sm leading-relaxed text-muted">
            {brand.tagline}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            {movie ? (
              <>
                <MovieStatus movie={movie} size="md" />
                {movie.certification ? (
                  <Badge variant="muted" size="md">
                    {movie.certification}
                  </Badge>
                ) : null}
                {movie.rating ? (
                  <span className="inline-flex items-center gap-1.5 text-sm text-accent">
                    <Star size={14} aria-hidden="true" fill="currentColor" />
                    {movie.rating.toFixed(1)}
                  </span>
                ) : null}
              </>
            ) : article ? (
              <>
                <EditorialLabels labels={article.labels} />
                <Badge variant="muted" size="md">
                  <span className="font-kannada tracking-normal">
                    {getNewsCategoryLabel(article.category)}
                  </span>
                </Badge>
              </>
            ) : null}
          </div>

          <h1 className="mt-5 font-kannada text-4xl leading-[1.08] font-bold text-balance text-white sm:text-5xl lg:text-6xl">
            {headline}
          </h1>

          <p className="mt-5 max-w-2xl font-kannada text-base leading-relaxed text-white/75 sm:text-lg">
            {support}
          </p>

          <p className="mt-5 text-xs text-muted">
            {movie
              ? movieMeta(movie)
              : article
                ? `${article.author} · ${formatRelative(article.publishedAt)}`
                : null}
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              to={primaryHref}
              className={buttonStyles({ size: 'lg', className: 'font-kannada' })}
            >
              {movie ? 'ಚಿತ್ರದ ವಿವರ' : 'ಸುದ್ದಿ ಓದಿ'}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            {movie ? (
              <Link
                to={`/gallery/movies/${movie.slug}`}
                className={buttonStyles({
                  variant: 'secondary',
                  size: 'lg',
                  className: 'font-kannada',
                })}
              >
                <Play size={16} aria-hidden="true" />
                ಗ್ಯಾಲರಿ ನೋಡಿ
              </Link>
            ) : (
              <Link
                to="/news"
                className={buttonStyles({
                  variant: 'secondary',
                  size: 'lg',
                  className: 'font-kannada',
                })}
              >
                ಎಲ್ಲಾ ಸುದ್ದಿ
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

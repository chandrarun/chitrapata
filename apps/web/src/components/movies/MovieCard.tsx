import { Heart, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { formatDate } from '../../lib/format.ts';
import { useFavorites } from '../../hooks/useFavorites.ts';
import type { Movie } from '../../types/index.ts';
import { MovieStatus } from './MovieStatus.tsx';

export type MovieCardVariant = 'poster' | 'wide' | 'row';

export interface MovieCardProps {
  movie: Movie;
  variant?: MovieCardVariant;
  showFavorite?: boolean;
  eager?: boolean;
  className?: string;
}

function releaseLine(movie: Movie): string | null {
  if (movie.releaseDate) {
    return formatDate(movie.releaseDate, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (movie.expectedRelease) {
    return `${movie.expectedRelease} ನಿರೀಕ್ಷೆ`;
  }
  return null;
}

function FavoriteButton({ movie }: { movie: Movie }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const active = isFavorite('movie', movie.id);

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleFavorite('movie', movie.id);
      }}
      aria-pressed={active}
      aria-label={
        active
          ? `${movie.title} ಅನ್ನು ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಿರಿ`
          : `${movie.title} ಅನ್ನು ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ`
      }
      className={cn(
        'absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition-colors',
        active
          ? 'border-accent/60 bg-black/60 text-accent'
          : 'border-white/15 bg-black/45 text-white/70 hover:text-white',
      )}
    >
      <Heart size={16} aria-hidden="true" fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}

export function MovieCard({
  movie,
  variant = 'poster',
  showFavorite = true,
  eager = false,
  className,
}: MovieCardProps) {
  const release = releaseLine(movie);

  if (variant === 'row') {
    return (
      <article className={cn('group relative', className)}>
        {showFavorite ? <FavoriteButton movie={movie} /> : null}
        <Link
          to={`/movies/${movie.slug}`}
          className="flex items-center gap-4 rounded-xl border border-border/60 bg-surface/50 p-3 transition-colors hover:border-accent/40 hover:bg-surface"
        >
          <img
            src={movie.poster}
            alt={`${movie.title} ಪೋಸ್ಟರ್`}
            loading={eager ? 'eager' : 'lazy'}
            className="h-24 w-16 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0 flex-1 pr-10">
            <h3 className="truncate font-kannada text-base font-semibold text-text">
              {movie.kannadaTitle ?? movie.title}
            </h3>
            <p className="mt-0.5 truncate text-xs text-muted">{movie.title}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <MovieStatus movie={movie} />
              {movie.rating ? (
                <span className="inline-flex items-center gap-1 text-xs text-accent">
                  <Star size={12} aria-hidden="true" fill="currentColor" />
                  {movie.rating.toFixed(1)}
                </span>
              ) : null}
            </div>
          </div>
        </Link>
      </article>
    );
  }

  if (variant === 'wide') {
    return (
      <article className={cn('group relative', className)}>
        {showFavorite ? <FavoriteButton movie={movie} /> : null}
        <Link to={`/movies/${movie.slug}`} className="block">
          <div className="relative overflow-hidden rounded-xl border border-border/60">
            <img
              src={movie.backdrop ?? movie.poster}
              alt={`${movie.title} ಚಿತ್ರದ ದೃಶ್ಯ`}
              loading={eager ? 'eager' : 'lazy'}
              className="aspect-16/9 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-4">
              <MovieStatus movie={movie} />
              <h3 className="mt-2 font-kannada text-lg leading-tight font-semibold text-white">
                {movie.kannadaTitle ?? movie.title}
              </h3>
              {release ? <p className="mt-1 text-xs text-white/65">{release}</p> : null}
            </div>
          </div>
        </Link>
      </article>
    );
  }

  return (
    <article className={cn('group relative', className)}>
      {showFavorite ? <FavoriteButton movie={movie} /> : null}
      <Link to={`/movies/${movie.slug}`} className="block">
        <div className="relative overflow-hidden rounded-xl border border-border/60 bg-surface-2">
          <img
            src={movie.poster}
            alt={`${movie.title} ಪೋಸ್ಟರ್`}
            loading={eager ? 'eager' : 'lazy'}
            className="aspect-2/3 w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          />
          <div className="absolute bottom-2.5 left-2.5">
            <MovieStatus movie={movie} />
          </div>
        </div>
        <h3 className="mt-3 truncate font-kannada text-[15px] font-semibold text-text transition-colors group-hover:text-accent">
          {movie.kannadaTitle ?? movie.title}
        </h3>
        <p className="mt-0.5 flex items-center gap-2 truncate text-xs text-muted">
          <span className="truncate">{movie.genre.slice(0, 2).join(' · ')}</span>
          {movie.rating ? (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-accent">
              <Star size={11} aria-hidden="true" fill="currentColor" />
              {movie.rating.toFixed(1)}
            </span>
          ) : null}
        </p>
      </Link>
    </article>
  );
}

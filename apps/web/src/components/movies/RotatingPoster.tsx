import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn.ts';

export type PosterLike = {
  id?: string;
  url: string;
  isPrimary?: boolean;
  sortOrder?: number;
};

/** Collect ordered unique poster URLs (primary first), falling back to posterUrl. */
export function moviePosterUrls(movie: {
  posterUrl?: string | null;
  posters?: PosterLike[] | null;
}): string[] {
  const rows = [...(movie.posters ?? [])].sort((a, b) => {
    const pri = Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary));
    if (pri !== 0) return pri;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });
  const urls = rows.map((p) => p.url).filter(Boolean);
  if (urls.length > 0) return [...new Set(urls)];
  return movie.posterUrl ? [movie.posterUrl] : [];
}

type RotatingPosterProps = {
  urls: string[];
  alt?: string;
  className?: string;
  imgClassName?: string;
  intervalMs?: number;
  showDots?: boolean;
  eager?: boolean;
};

export function RotatingPoster({
  urls,
  alt = '',
  className,
  imgClassName,
  intervalMs = 4000,
  showDots = true,
  eager = false,
}: RotatingPosterProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = urls.length;

  useEffect(() => {
    setIndex(0);
  }, [urls.join('|')]);

  useEffect(() => {
    if (count < 2 || paused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [count, paused, intervalMs]);

  if (count === 0) {
    return <div className={cn('h-full w-full bg-surface-2', className)} />;
  }

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden bg-surface-2', className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {urls.map((url, i) => (
        <img
          key={`${url}-${i}`}
          src={url}
          alt={i === index ? alt : ''}
          loading={eager && i === 0 ? 'eager' : 'lazy'}
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-700',
            i === index ? 'opacity-100' : 'opacity-0',
            imgClassName,
          )}
        />
      ))}

      {showDots && count > 1 ? (
        <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 gap-0.5">
          {urls.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Poster ${i + 1}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIndex(i);
              }}
              className="flex h-7 w-7 items-center justify-center"
            >
              <span
                className={cn(
                  'block h-1.5 w-1.5 rounded-full transition',
                  i === index ? 'scale-125 bg-accent' : 'bg-white/55',
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

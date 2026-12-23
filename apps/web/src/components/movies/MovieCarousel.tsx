import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import type { Movie } from '../../types/index.ts';
import { PosterSkeleton } from '../common/Skeleton.tsx';
import { SectionHeader } from '../common/SectionHeader.tsx';
import { MovieCard } from './MovieCard.tsx';
import type { MovieCardVariant } from './MovieCard.tsx';

export interface MovieCarouselProps {
  title: string;
  movies: Movie[];
  eyebrow?: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  variant?: MovieCardVariant;
  loading?: boolean;
  headingLevel?: 'h2' | 'h3';
  className?: string;
}

const itemWidths: Record<MovieCardVariant, string> = {
  poster: 'w-40 sm:w-44 lg:w-48',
  wide: 'w-72 sm:w-80 lg:w-96',
  row: 'w-72 sm:w-80',
};

export function MovieCarousel({
  title,
  movies,
  eyebrow,
  description,
  href,
  linkLabel,
  variant = 'poster',
  loading = false,
  headingLevel = 'h2',
  className,
}: MovieCarouselProps) {
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const syncEdges = useCallback(() => {
    const node = scrollerRef.current;
    if (!node) {
      return;
    }
    setAtStart(node.scrollLeft <= 8);
    setAtEnd(node.scrollLeft + node.clientWidth >= node.scrollWidth - 8);
  }, []);

  useEffect(() => {
    syncEdges();
  }, [syncEdges, movies.length, loading]);

  const scrollBy = (direction: -1 | 1) => {
    const node = scrollerRef.current;
    if (!node) {
      return;
    }
    node.scrollBy({ left: direction * Math.max(280, node.clientWidth * 0.8), behavior: 'smooth' });
  };

  if (!loading && movies.length === 0) {
    return null;
  }

  return (
    <section className={cn('relative', className)} aria-label={title}>
      <SectionHeader
        title={title}
        eyebrow={eyebrow}
        description={description}
        href={href}
        linkLabel={linkLabel}
        as={headingLevel}
        action={
          href ? undefined : (
            <div className="hidden items-center gap-2 md:flex">
              <CarouselButton direction="left" disabled={atStart} onClick={() => scrollBy(-1)} />
              <CarouselButton direction="right" disabled={atEnd} onClick={() => scrollBy(1)} />
            </div>
          )
        }
      />

      <div className="relative">
        <ul
          ref={scrollerRef}
          onScroll={syncEdges}
          className="scrollbar-hide -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0"
        >
          {loading
            ? Array.from({ length: 6 }).map((_, index) => (
                <li key={index} className={cn('shrink-0', itemWidths[variant])}>
                  <PosterSkeleton />
                </li>
              ))
            : movies.map((movie, index) => (
                <li
                  key={movie.id}
                  className={cn('shrink-0 snap-start', itemWidths[variant])}
                >
                  <MovieCard movie={movie} variant={variant} eager={index < 3} />
                </li>
              ))}
        </ul>

        {href ? (
          <div className="pointer-events-none absolute -top-14 right-0 hidden md:block">
            <div className="pointer-events-auto flex items-center gap-2">
              <CarouselButton direction="left" disabled={atStart} onClick={() => scrollBy(-1)} />
              <CarouselButton direction="right" disabled={atEnd} onClick={() => scrollBy(1)} />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function CarouselButton({
  direction,
  disabled,
  onClick,
}: {
  direction: 'left' | 'right';
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = direction === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={direction === 'left' ? 'ಹಿಂದಕ್ಕೆ ಸರಿಸಿ' : 'ಮುಂದಕ್ಕೆ ಸರಿಸಿ'}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-2/70 text-muted transition-colors hover:border-accent/50 hover:text-text disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

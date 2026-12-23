import { Film } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import type { Movie } from '../../types/index.ts';
import { EmptyState } from '../common/EmptyState.tsx';
import { PosterSkeleton } from '../common/Skeleton.tsx';
import { MovieCard } from './MovieCard.tsx';

export interface MovieGridProps {
  movies: Movie[];
  loading?: boolean;
  skeletonCount?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function MovieGrid({
  movies,
  loading = false,
  skeletonCount = 10,
  emptyTitle = 'ಚಿತ್ರಗಳು ಸಿಗಲಿಲ್ಲ',
  emptyDescription = 'ಬೇರೆ ಫಿಲ್ಟರ್ ಅಥವಾ ಹುಡುಕಾಟ ಪದವನ್ನು ಪ್ರಯತ್ನಿಸಿ.',
  className,
}: MovieGridProps) {
  if (loading) {
    return (
      <div
        className={cn(
          'grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5',
          className,
        )}
      >
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <PosterSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (movies.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={<Film size={22} aria-hidden="true" />}
      />
    );
  }

  return (
    <ul
      className={cn('grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5', className)}
    >
      {movies.map((movie, index) => (
        <li key={movie.id}>
          <MovieCard movie={movie} eager={index < 5} />
        </li>
      ))}
    </ul>
  );
}

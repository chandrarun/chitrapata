import { Badge } from '../common/Badge.tsx';
import type { BadgeSize, BadgeVariant } from '../common/Badge.tsx';
import {
  getMovieStatusLabel,
  getTheatreLabel,
  getUpcomingLabel,
} from '../../lib/labels.ts';
import type { Movie } from '../../types/index.ts';

export interface MovieStatusProps {
  movie: Movie;
  size?: BadgeSize;
  className?: string;
}

interface Resolved {
  label: string;
  variant: BadgeVariant;
}

export function resolveMovieStatus(movie: Movie): Resolved {
  if (movie.theatreLabel) {
    return {
      label: getTheatreLabel(movie.theatreLabel),
      variant: movie.theatreLabel === 'housefull' ? 'breaking' : 'solid',
    };
  }
  if (movie.upcomingLabel) {
    return { label: getUpcomingLabel(movie.upcomingLabel), variant: 'accent' };
  }
  return { label: getMovieStatusLabel(movie.status), variant: 'default' };
}

export function MovieStatus({ movie, size = 'sm', className }: MovieStatusProps) {
  const { label, variant } = resolveMovieStatus(movie);
  return (
    <Badge variant={variant} size={size} className={className}>
      <span className="font-kannada tracking-normal">{label}</span>
    </Badge>
  );
}

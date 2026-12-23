import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { formatDate } from '../../lib/format.ts';
import { getEventTypeLabel } from '../../lib/labels.ts';
import type { CinemaEvent, Movie } from '../../types/index.ts';
import { Badge } from '../common/Badge.tsx';
import { EmptyState } from '../common/EmptyState.tsx';
import { Skeleton } from '../common/Skeleton.tsx';

export interface CalendarListProps {
  events: CinemaEvent[];
  movies?: ReadonlyMap<string, Movie>;
  loading?: boolean;
  skeletonCount?: number;
  groupByMonth?: boolean;
  emptyTitle?: string;
  className?: string;
}

interface MonthGroup {
  key: string;
  label: string;
  events: CinemaEvent[];
}

function groupEvents(events: CinemaEvent[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();

  for (const event of events) {
    const key = event.date.slice(0, 7);
    const existing = groups.get(key);
    if (existing) {
      existing.events.push(event);
    } else {
      groups.set(key, {
        key,
        label: formatDate(event.date, { month: 'long', year: 'numeric', day: undefined }),
        events: [event],
      });
    }
  }

  return [...groups.values()];
}

function EventRow({ event, movie }: { event: CinemaEvent; movie?: Movie }) {
  const date = new Date(event.date);
  const isPast = date.getTime() < Date.now();

  return (
    <li className="flex gap-4 border-b border-border/50 py-4 last:border-b-0">
      <div
        className={cn(
          'flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border',
          isPast ? 'border-border/60 bg-surface/40 text-muted' : 'border-accent/40 bg-accent/8 text-accent',
        )}
      >
        <span className="font-sans text-lg leading-none font-semibold">
          {formatDate(event.date, { day: 'numeric', month: undefined, year: undefined })}
        </span>
        <span className="mt-0.5 font-kannada text-[10px] leading-none">
          {formatDate(event.date, { month: 'short', day: undefined, year: undefined })}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isPast ? 'muted' : 'accent'}>
            <span className="font-kannada tracking-normal">
              {getEventTypeLabel(event.eventType)}
            </span>
          </Badge>
          <time dateTime={event.date} className="text-xs text-muted">
            {formatDate(event.date, { weekday: 'long', day: undefined, month: undefined, year: undefined })}
          </time>
        </div>
        <p className={cn('mt-2 text-sm leading-snug', isPast ? 'text-muted' : 'text-text')}>
          {event.title}
        </p>
        {movie ? (
          <Link
            to={`/movies/${movie.slug}`}
            className="mt-1.5 inline-block font-kannada text-xs text-accent transition-opacity hover:opacity-80"
          >
            {movie.kannadaTitle ?? movie.title}
          </Link>
        ) : null}
      </div>
    </li>
  );
}

export function CalendarList({
  events,
  movies,
  loading = false,
  skeletonCount = 5,
  groupByMonth = true,
  emptyTitle = 'ಈ ಅವಧಿಗೆ ಯಾವುದೇ ಕಾರ್ಯಕ್ರಮ ಇಲ್ಲ',
  className,
}: CalendarListProps) {
  if (loading) {
    return (
      <div className={cn('space-y-4', className)}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <div key={index} className="flex gap-4">
            <Skeleton className="h-14 w-14 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2.5 py-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description="ಬೇರೆ ತಿಂಗಳನ್ನು ಆಯ್ಕೆ ಮಾಡಿ ನೋಡಿ."
        icon={<CalendarDays size={22} aria-hidden="true" />}
      />
    );
  }

  if (!groupByMonth) {
    return (
      <ul className={className}>
        {events.map((event) => (
          <EventRow
            key={event.id}
            event={event}
            movie={event.movieId ? movies?.get(event.movieId) : undefined}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className={cn('space-y-10', className)}>
      {groupEvents(events).map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h3 className="mb-3 font-kannada text-sm font-semibold tracking-[0.12em] text-accent uppercase">
            {group.label}
          </h3>
          <ul>
            {group.events.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                movie={event.movieId ? movies?.get(event.movieId) : undefined}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

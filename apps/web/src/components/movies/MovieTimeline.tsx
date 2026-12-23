import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { formatDate } from '../../lib/format.ts';
import { getProductionStageLabel } from '../../lib/labels.ts';
import type { Movie } from '../../types/index.ts';

export interface MovieTimelineProps {
  movie: Movie;
  showHeading?: boolean;
  className?: string;
}

export function MovieTimeline({ movie, showHeading = true, className }: MovieTimelineProps) {
  const completedCount = movie.timeline.filter((item) => item.completed).length;
  const progress = movie.timeline.length
    ? Math.round((completedCount / movie.timeline.length) * 100)
    : 0;

  return (
    <div
      className={cn(
        'rounded-2xl border border-border/60 bg-surface/40 p-5 sm:p-6',
        className,
      )}
    >
      {showHeading ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-kannada text-lg font-semibold text-text">
              <Link to={`/movies/${movie.slug}`} className="transition-colors hover:text-accent">
                {movie.kannadaTitle ?? movie.title}
              </Link>
            </h3>
            <p className="mt-0.5 font-kannada text-xs text-muted">
              ಪ್ರಸ್ತುತ ಹಂತ · {getProductionStageLabel(movie.productionStage)}
            </p>
          </div>
          <span className="shrink-0 font-sans text-sm text-accent">{progress}%</span>
        </div>
      ) : null}

      <div className="relative">
        <ol className="scrollbar-hide flex gap-0 overflow-x-auto pb-1">
          {movie.timeline.map((item, index) => {
            const isCurrent = item.stage === movie.productionStage;
            const isLast = index === movie.timeline.length - 1;

            return (
              <li key={item.stage} className="flex min-w-27 shrink-0 flex-col sm:min-w-32">
                <div className="flex items-center" aria-hidden="true">
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                      item.completed
                        ? 'border-accent bg-accent text-[#14241c]'
                        : 'border-border bg-surface-2 text-muted',
                      isCurrent && 'ring-3 ring-accent/25',
                    )}
                  >
                    {item.completed ? (
                      <Check size={13} strokeWidth={3} />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-muted" />
                    )}
                  </span>
                  {!isLast ? (
                    <span
                      className={cn(
                        'h-px flex-1',
                        item.completed ? 'bg-accent/60' : 'bg-border',
                      )}
                    />
                  ) : null}
                </div>
                <p
                  className={cn(
                    'mt-3 pr-3 font-kannada text-xs leading-snug',
                    item.completed ? 'text-text' : 'text-muted',
                    isCurrent && 'font-semibold text-accent',
                  )}
                >
                  {getProductionStageLabel(item.stage)}
                </p>
                <p className="mt-1 pr-3 text-[10.5px] text-muted/80">
                  {item.date
                    ? formatDate(item.date, { day: 'numeric', month: 'short', year: '2-digit' })
                    : '—'}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

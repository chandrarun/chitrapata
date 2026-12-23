import type { ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import type { GalleryFilters as GalleryFilterState } from '../../services/index.ts';
import {
  eventTypeMap,
  photographyTypeMap,
  professionMap,
} from '../../lib/labels.ts';
import type { EventType, Movie, PersonProfession, PhotographyType } from '../../types/index.ts';

export type { GalleryFilterState };

export interface GalleryFiltersProps {
  value: GalleryFilterState;
  onChange: (next: GalleryFilterState) => void;
  movies?: Movie[];
  resultCount?: number;
  className?: string;
}

const photographyTypes = Object.keys(photographyTypeMap) as PhotographyType[];

const eventTypes: EventType[] = [
  'first-look',
  'teaser',
  'trailer',
  'audio-launch',
  'release',
  'premiere',
  'awards',
  'festival',
  'press-meet',
];

const professions: PersonProfession[] = ['actor', 'actress', 'director', 'cinematographer'];

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-full border px-3.5 py-1.5 font-kannada text-xs transition-colors',
        active
          ? 'border-accent bg-accent/12 text-accent'
          : 'border-border bg-surface-2/50 text-muted hover:border-accent/40 hover:text-text',
      )}
    >
      {children}
    </button>
  );
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function GalleryFilters({
  value,
  onChange,
  movies = [],
  resultCount,
  className,
}: GalleryFiltersProps) {
  const hasFilters = Boolean(
    value.photographyType || value.eventType || value.movieSlug || value.profession,
  );

  const toggle = <K extends keyof GalleryFilterState>(
    key: K,
    next: GalleryFilterState[K],
  ) => {
    onChange({ ...value, [key]: value[key] === next ? undefined : next });
  };

  return (
    <div
      className={cn('rounded-2xl border border-border/60 bg-surface/40 p-5 sm:p-6', className)}
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="inline-flex items-center gap-2 font-kannada text-sm font-semibold text-text">
          <SlidersHorizontal size={15} aria-hidden="true" className="text-accent" />
          ಫಿಲ್ಟರ್
          {typeof resultCount === 'number' ? (
            <span className="font-sans text-xs font-normal text-muted">
              ({resultCount} ಚಿತ್ರ)
            </span>
          ) : null}
        </p>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => onChange({})}
            className="inline-flex items-center gap-1.5 font-kannada text-xs text-muted transition-colors hover:text-accent"
          >
            <X size={13} aria-hidden="true" />
            ಎಲ್ಲಾ ತೆಗೆಯಿರಿ
          </button>
        ) : null}
      </div>

      <div className="space-y-5">
        <FilterGroup label="ಛಾಯಾಗ್ರಹಣ ಪ್ರಕಾರ">
          {photographyTypes.map((type) => (
            <Chip
              key={type}
              active={value.photographyType === type}
              onClick={() => toggle('photographyType', type)}
            >
              {photographyTypeMap[type]}
            </Chip>
          ))}
        </FilterGroup>

        <FilterGroup label="ಕಾರ್ಯಕ್ರಮ">
          {eventTypes.map((type) => (
            <Chip
              key={type}
              active={value.eventType === type}
              onClick={() => toggle('eventType', type)}
            >
              {eventTypeMap[type]}
            </Chip>
          ))}
        </FilterGroup>

        <FilterGroup label="ವೃತ್ತಿ">
          {professions.map((profession) => (
            <Chip
              key={profession}
              active={value.profession === profession}
              onClick={() => toggle('profession', profession)}
            >
              {professionMap[profession]}
            </Chip>
          ))}
        </FilterGroup>

        {movies.length > 0 ? (
          <div>
            <label
              htmlFor="gallery-movie-filter"
              className="mb-2.5 block text-[10.5px] font-semibold uppercase tracking-[0.22em] text-muted"
            >
              ಚಿತ್ರ
            </label>
            <select
              id="gallery-movie-filter"
              value={value.movieSlug ?? ''}
              onChange={(event) => {
                onChange({ ...value, movieSlug: event.target.value || undefined });
              }}
              className="w-full max-w-xs rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 font-kannada text-sm text-text focus:border-accent/60 focus:outline-none"
            >
              <option value="">ಎಲ್ಲಾ ಚಿತ್ರಗಳು</option>
              {movies.map((movie) => (
                <option key={movie.id} value={movie.slug}>
                  {movie.kannadaTitle ?? movie.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

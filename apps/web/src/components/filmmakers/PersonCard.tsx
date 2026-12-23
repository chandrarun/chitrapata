import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { getProfessionLabel } from '../../lib/labels.ts';
import { useFavorites } from '../../hooks/useFavorites.ts';
import type { Person } from '../../types/index.ts';

export type PersonCardVariant = 'portrait' | 'circle' | 'row';

export interface PersonCardProps {
  person: Person;
  variant?: PersonCardVariant;
  showFavorite?: boolean;
  eager?: boolean;
  className?: string;
}

export function PersonCard({
  person,
  variant = 'portrait',
  showFavorite = false,
  eager = false,
  className,
}: PersonCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorite = isFavorite('person', person.id);
  const loading = eager ? 'eager' : 'lazy';
  const profession = getProfessionLabel(person.profession);

  if (variant === 'circle') {
    return (
      <article className={cn('group text-center', className)}>
        <Link to={`/filmmakers/${person.slug}`} className="block">
          <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full border border-border/70 bg-surface-2">
            <img
              src={person.portrait}
              alt={`${person.name} ಅವರ ಭಾವಚಿತ್ರ`}
              loading={loading}
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
            />
          </div>
          <h3 className="mt-3 truncate font-kannada text-sm font-semibold text-text transition-colors group-hover:text-accent">
            {person.kannadaName}
          </h3>
          <p className="mt-0.5 truncate font-kannada text-xs text-muted">{profession}</p>
        </Link>
      </article>
    );
  }

  if (variant === 'row') {
    return (
      <article className={cn('group', className)}>
        <Link
          to={`/filmmakers/${person.slug}`}
          className="flex items-center gap-4 rounded-xl border border-border/60 bg-surface/40 p-3 transition-colors hover:border-accent/40 hover:bg-surface"
        >
          <img
            src={person.portrait}
            alt={`${person.name} ಅವರ ಭಾವಚಿತ್ರ`}
            loading={loading}
            className="h-14 w-14 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-kannada text-base font-semibold text-text">
              {person.kannadaName}
            </h3>
            <p className="truncate text-xs text-muted">
              {person.name} · <span className="font-kannada">{profession}</span>
            </p>
          </div>
          <span className="shrink-0 font-sans text-xs text-muted">
            {person.filmography.length} ಚಿತ್ರ
          </span>
        </Link>
      </article>
    );
  }

  return (
    <article className={cn('group relative', className)}>
      {showFavorite ? (
        <button
          type="button"
          onClick={() => {
            toggleFavorite('person', person.id);
          }}
          aria-pressed={favorite}
          aria-label={
            favorite
              ? `${person.name} ಅವರನ್ನು ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಿರಿ`
              : `${person.name} ಅವರನ್ನು ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ`
          }
          className={cn(
            'absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition-colors',
            favorite
              ? 'border-accent/60 bg-black/60 text-accent'
              : 'border-white/15 bg-black/45 text-white/70 hover:text-white',
          )}
        >
          <Heart size={16} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />
        </button>
      ) : null}

      <Link to={`/filmmakers/${person.slug}`} className="block">
        <div className="relative overflow-hidden rounded-xl border border-border/60 bg-surface-2">
          <img
            src={person.portrait}
            alt={`${person.name} ಅವರ ಭಾವಚಿತ್ರ`}
            loading={loading}
            className="aspect-4/5 w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-3.5">
            <h3 className="truncate font-kannada text-[15px] font-semibold text-white">
              {person.kannadaName}
            </h3>
            <p className="mt-0.5 truncate font-kannada text-xs text-white/65">{profession}</p>
          </div>
        </div>
      </Link>
    </article>
  );
}

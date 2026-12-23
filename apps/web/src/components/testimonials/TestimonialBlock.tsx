import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { getProfessionLabel } from '../../lib/labels.ts';
import type { Movie, Person, Testimonial } from '../../types/index.ts';

export interface TestimonialBlockProps {
  testimonial: Testimonial;
  person?: Person;
  movie?: Movie;
  /** Alternates the editorial layout so a list reads like magazine spreads. */
  flip?: boolean;
  className?: string;
}

export function TestimonialBlock({
  testimonial,
  person,
  movie,
  flip = false,
  className,
}: TestimonialBlockProps) {
  return (
    <figure
      className={cn(
        'grid items-start gap-6 border-b border-border/50 py-10 sm:gap-10 sm:py-14',
        person ? 'sm:grid-cols-[1fr_2.2fr]' : '',
        className,
      )}
    >
      {person ? (
        <div className={cn('flex items-center gap-4', flip && 'sm:order-2')}>
          <img
            src={person.portrait}
            alt={`${person.name} ಅವರ ಭಾವಚಿತ್ರ`}
            loading="lazy"
            className="h-16 w-16 shrink-0 rounded-full object-cover ring-1 ring-border sm:h-20 sm:w-20"
          />
          <div className="min-w-0">
            <Link
              to={`/filmmakers/${person.slug}`}
              className="block truncate font-kannada text-base font-semibold text-text transition-colors hover:text-accent"
            >
              {person.kannadaName}
            </Link>
            <p className="mt-0.5 truncate font-kannada text-xs text-muted">
              {getProfessionLabel(person.profession)}
            </p>
          </div>
        </div>
      ) : null}

      <div className={cn('min-w-0', flip && 'sm:order-1')}>
        <blockquote className="font-display text-xl leading-relaxed text-text sm:text-2xl">
          {testimonial.quote}
        </blockquote>
        <figcaption className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          {movie ? (
            <Link
              to={`/movies/${movie.slug}`}
              className="font-kannada text-accent transition-opacity hover:opacity-80"
            >
              {movie.kannadaTitle ?? movie.title}
            </Link>
          ) : null}
          {testimonial.videoId && movie ? (
            <Link
              to={`/movies/${movie.slug}`}
              className="inline-flex items-center gap-1.5 font-kannada transition-colors hover:text-text"
            >
              <Play size={13} aria-hidden="true" />
              ವಿಡಿಯೋ ನೋಡಿ
            </Link>
          ) : null}
        </figcaption>
      </div>
    </figure>
  );
}

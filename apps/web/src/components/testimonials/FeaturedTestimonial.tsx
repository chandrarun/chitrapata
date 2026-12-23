import { ArrowRight, Quote } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { getProfessionLabel } from '../../lib/labels.ts';
import type { Movie, Person, Testimonial } from '../../types/index.ts';
import { Skeleton } from '../common/Skeleton.tsx';

export interface FeaturedTestimonialProps {
  testimonial: Testimonial | null;
  person?: Person;
  movie?: Movie;
  loading?: boolean;
  className?: string;
}

export function FeaturedTestimonial({
  testimonial,
  person,
  movie,
  loading = false,
  className,
}: FeaturedTestimonialProps) {
  if (loading) {
    return (
      <div className={cn('grid gap-8 lg:grid-cols-[auto_1fr]', className)}>
        <Skeleton className="h-28 w-28 rounded-full" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-full max-w-2xl" />
          <Skeleton className="h-6 w-4/5 max-w-xl" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
    );
  }

  if (!testimonial) {
    return null;
  }

  return (
    <figure
      className={cn(
        'relative overflow-hidden border-t border-b border-border/60 py-12 sm:py-16',
        className,
      )}
    >
      {movie?.backdrop ? (
        <>
          <img
            src={movie.backdrop}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="absolute inset-0 -z-20 h-full w-full object-cover opacity-12"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/85 to-bg/60"
          />
        </>
      ) : null}

      <Quote
        size={120}
        aria-hidden="true"
        className="pointer-events-none absolute -top-4 right-2 -z-10 text-accent/8"
      />

      <div className="grid items-center gap-8 sm:grid-cols-[auto_1fr] sm:gap-12">
        {person ? (
          <img
            src={person.portrait}
            alt={`${person.name} ಅವರ ಭಾವಚಿತ್ರ`}
            loading="lazy"
            className="h-24 w-24 rounded-full object-cover ring-1 ring-accent/30 sm:h-32 sm:w-32"
          />
        ) : null}

        <div className="min-w-0">
          <blockquote className="font-display text-2xl leading-snug text-balance text-text sm:text-3xl lg:text-4xl">
            <span aria-hidden="true" className="text-accent">
              “
            </span>
            {testimonial.quote}
            <span aria-hidden="true" className="text-accent">
              ”
            </span>
          </blockquote>

          <figcaption className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            {person ? (
              <Link
                to={`/filmmakers/${person.slug}`}
                className="font-kannada font-semibold text-text transition-colors hover:text-accent"
              >
                {person.kannadaName}
              </Link>
            ) : null}
            {person ? (
              <span className="font-kannada text-muted">
                {getProfessionLabel(person.profession)}
              </span>
            ) : null}
            {movie ? (
              <>
                <span aria-hidden="true" className="text-muted/50">
                  ·
                </span>
                <Link
                  to={`/movies/${movie.slug}`}
                  className="group inline-flex items-center gap-1.5 font-kannada text-accent"
                >
                  {movie.kannadaTitle ?? movie.title}
                  <ArrowRight
                    size={13}
                    aria-hidden="true"
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </>
            ) : null}
          </figcaption>
        </div>
      </div>
    </figure>
  );
}

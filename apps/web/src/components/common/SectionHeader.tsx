import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';

export interface SectionHeaderProps {
  title: string;
  eyebrow?: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  action?: ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}

export function SectionHeader({
  title,
  eyebrow,
  description,
  href,
  linkLabel = 'View All',
  action,
  as: Heading = 'h2',
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn('mb-5 flex flex-wrap items-center justify-between gap-3', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-accent">{eyebrow}</p>
        ) : null}
        <Heading className="section-label text-2xl font-bold tracking-tight sm:text-3xl">{title}</Heading>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {action ??
        (href ? (
          <Link
            to={href}
            className="group inline-flex shrink-0 items-center gap-1 text-sm text-muted transition-colors hover:text-accent"
          >
            {linkLabel}
            <ArrowRight
              size={14}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        ) : null)}
    </div>
  );
}

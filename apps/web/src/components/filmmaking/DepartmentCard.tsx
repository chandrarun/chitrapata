import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../lib/cn.ts';

export interface DepartmentCardProps {
  slug: string;
  title: string;
  description?: string | null;
  approvedCount?: number | null;
  icon?: string | null;
  className?: string;
}

export function DepartmentCard({
  slug,
  title,
  description,
  approvedCount,
  icon,
  className,
}: DepartmentCardProps) {
  const countLabel =
    approvedCount == null
      ? null
      : approvedCount === 1
        ? '1 resource'
        : `${approvedCount} resources`;

  return (
    <Link
      to={`/filmmaking/${slug}`}
      className={cn(
        'group flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 transition duration-200',
        'hover:border-accent/50 hover:bg-surface-2/80',
        className,
      )}
    >
      <div>
        {icon ? (
          <span className="mb-3 block text-2xl" aria-hidden>
            {icon}
          </span>
        ) : null}
        <h2 className="text-xl font-bold tracking-tight text-text transition group-hover:text-accent sm:text-2xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-3 text-sm leading-relaxed text-muted line-clamp-4">{description}</p>
        ) : null}
      </div>
      <div className="mt-6 flex items-center justify-between gap-3">
        {countLabel ? (
          <span className="text-xs text-muted">{countLabel}</span>
        ) : (
          <span />
        )}
        <span className="inline-flex items-center gap-1.5 text-sm text-accent">
          Explore
          <ArrowRight
            size={14}
            aria-hidden
            className="transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </div>
    </Link>
  );
}

import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { container } from '../../lib/layout.ts';

export interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  eyebrow,
  description,
  children,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('border-b border-border/60 pt-12 pb-10 sm:pt-16', className)}>
      <div className={container}>
        {eyebrow ? (
          <p className="mb-3 text-[11px] font-semibold tracking-[0.28em] text-accent uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-kannada text-3xl leading-tight font-bold text-balance text-text sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-4 max-w-2xl font-kannada text-sm leading-relaxed text-muted sm:text-base">
            {description}
          </p>
        ) : null}
        {children ? <div className="mt-8">{children}</div> : null}
      </div>
    </div>
  );
}

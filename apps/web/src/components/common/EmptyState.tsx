import type { ReactNode } from 'react';
import { SearchX } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { Button } from './Button.tsx';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  const resolvedAction =
    action ??
    (actionLabel && onAction ? (
      <Button type="button" onClick={onAction}>
        {actionLabel}
      </Button>
    ) : null);

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-border/70 border-dashed bg-surface/40 px-6 py-16 text-center',
        className,
      )}
    >
      <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface-2 text-accent">
        {icon ?? <SearchX size={24} aria-hidden="true" />}
      </span>
      <p className="font-kannada text-lg text-text">{title}</p>
      {description ? (
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      ) : null}
      {resolvedAction ? <div className="mt-6">{resolvedAction}</div> : null}
    </div>
  );
}

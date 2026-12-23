import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export type BadgeVariant = 'default' | 'accent' | 'solid' | 'breaking' | 'muted';
export type BadgeSize = 'sm' | 'md';

const variants: Record<BadgeVariant, string> = {
  default: 'border-border bg-surface-2/80 text-text',
  accent: 'border-accent/35 bg-accent/12 text-accent',
  solid: 'border-transparent bg-accent text-[#14241c]',
  breaking: 'border-transparent bg-red-600 text-white',
  muted: 'border-border/70 bg-transparent text-muted',
};

const sizes: Record<BadgeSize, string> = {
  sm: 'h-5 px-2 text-[10px]',
  md: 'h-6.5 px-3 text-xs',
};

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: ReactNode;
  className?: string;
}

export function Badge({
  children,
  variant = 'default',
  size = 'sm',
  icon,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border font-medium uppercase tracking-[0.12em]',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

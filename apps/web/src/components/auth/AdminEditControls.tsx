import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore.ts';

/** Inline edit control — only rendered when an admin session is active. */
export function AdminEditLink({
  to,
  label = 'Edit',
  className,
}: {
  to: string;
  label?: string;
  className?: string;
}) {
  const admin = useAuthStore((s) => s.admin);
  if (!admin) return null;
  return (
    <Link
      to={to}
      className={
        className ??
        'inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent/20'
      }
    >
      <Pencil size={12} aria-hidden="true" />
      {label}
    </Link>
  );
}

/** Compact pencil on list tiles — only when an admin session is active. */
export function AdminEditIcon({ to, label = 'Edit' }: { to: string; label?: string }) {
  const admin = useAuthStore((s) => s.admin);
  if (!admin) return null;
  return (
    <Link
      to={to}
      onClick={(e) => e.stopPropagation()}
      title={label}
      aria-label={label}
      className="absolute right-1.5 top-1.5 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-bg/95 text-accent shadow-sm transition hover:border-accent/50 hover:bg-accent/10 sm:right-2 sm:top-2 sm:h-9 sm:w-9"
    >
      <Pencil size={14} aria-hidden="true" />
    </Link>
  );
}

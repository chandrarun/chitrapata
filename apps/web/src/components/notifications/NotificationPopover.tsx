import { Link } from 'react-router-dom';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type { AdminNotification } from '../../api/notifications.ts';
import { cn } from '../../lib/cn.ts';
import { EmptyState } from '../common/EmptyState.tsx';
import { Skeleton } from '../common/Skeleton.tsx';

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

type Props = {
  id: string;
  list: UseQueryResult<{ data: AdminNotification[]; pagination: { total: number } }>;
  markRead: UseMutationResult<unknown, Error, string, unknown>;
  markAll: UseMutationResult<unknown, Error, void, unknown>;
  onClose: () => void;
};

export function NotificationPopover({ id, list, markRead, markAll, onClose }: Props) {
  const items = list.data?.data ?? [];

  return (
    <div
      id={id}
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 top-full z-50 mt-2 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-xl border border-border bg-bg shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <h2 className="text-sm font-semibold text-text">Notifications</h2>
        <button
          type="button"
          className="text-xs font-medium text-accent disabled:opacity-40"
          disabled={markAll.isPending || items.every((n) => n.read)}
          onClick={() => markAll.mutate()}
        >
          Mark all as read
        </button>
      </div>

      <div className="max-h-[min(70vh,24rem)] overflow-y-auto">
        {list.isLoading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="p-4">
            <EmptyState title="Could not load notifications" actionLabel="Retry" onAction={() => void list.refetch()} />
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">No notifications yet.</div>
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  to={n.href}
                  onClick={() => {
                    if (!n.read) markRead.mutate(n.id);
                    onClose();
                  }}
                  className={cn(
                    'flex gap-3 px-3 py-3 transition hover:bg-surface-2/80',
                    !n.read && 'bg-accent/5',
                  )}
                >
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-surface-2">
                    {n.imageUrl ? (
                      <img src={n.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[9px] text-muted">—</div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn('text-sm leading-snug text-text', !n.read && 'font-semibold')}>
                        {n.title}
                      </p>
                      {!n.read ? (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.message}</p>
                    <p className="mt-1 flex flex-wrap gap-x-2 text-[10px] uppercase tracking-wide text-muted">
                      <span>{n.type.replaceAll('_', ' ')}</span>
                      <span>{relativeTime(n.createdAt)}</span>
                      {n.sourceName ? <span>{n.sourceName}</span> : null}
                      {n.verificationStatus ? <span>{n.verificationStatus}</span> : null}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="border-t border-border px-3 py-2 text-[10px] text-muted">
        Badge refreshes about every 60s or when you return to this tab.
      </p>
    </div>
  );
}

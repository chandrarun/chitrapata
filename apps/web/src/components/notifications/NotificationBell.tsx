import { useEffect, useId, useRef } from 'react';
import { Bell } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { formatUnreadBadge, useAdminNotificationsUi } from '../../api/notifications.ts';
import { NotificationPopover } from './NotificationPopover.tsx';

export function NotificationBell() {
  const ui = useAdminNotificationsUi();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const badge = formatUnreadBadge(ui.unreadCount);

  useEffect(() => {
    if (!ui.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ui.close();
    };
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) ui.close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [ui.open, ui.close]);

  if (!ui.enabled) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={ui.toggle}
        aria-label={
          badge
            ? `Notifications, ${ui.unreadCount > 99 ? '99 or more' : ui.unreadCount} unread`
            : 'Notifications'
        }
        title="Notifications"
        aria-expanded={ui.open}
        aria-controls={panelId}
        className={cn(
          'relative flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted transition hover:border-accent/40 hover:text-text',
          ui.open && 'border-accent/50 text-accent',
        )}
      >
        <Bell size={16} aria-hidden="true" />
        {badge ? (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-[1.15rem] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-[#14241c]">
            {badge}
          </span>
        ) : null}
      </button>
      {ui.open ? (
        <NotificationPopover
          id={panelId}
          list={ui.list}
          markRead={ui.markRead}
          markAll={ui.markAll}
          onClose={ui.close}
        />
      ) : null}
    </div>
  );
}

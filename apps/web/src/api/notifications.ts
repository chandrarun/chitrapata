import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch } from './client.ts';
import { useAuthStore } from '../stores/authStore.ts';

export type AdminNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  entitySlug?: string | null;
  imageUrl?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  verificationStatus?: string | null;
  createdAt: string;
  read: boolean;
  readAt?: string | null;
  href: string;
};

const UNREAD_KEY = ['admin-notifications-unread'] as const;
const LIST_KEY = ['admin-notifications-list'] as const;
/** ~60s — agent cadence is ~10 min; avoid aggressive polling. */
export const NOTIFICATION_POLL_MS = 60_000;

export function useNotificationUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: UNREAD_KEY,
    queryFn: () =>
      apiGet<{ data: { unreadCount: number } }>('/admin/notifications/unread-count').then(
        (r) => r.data.unreadCount,
      ),
    enabled,
    refetchInterval: enabled ? NOTIFICATION_POLL_MS : false,
    refetchOnWindowFocus: enabled,
  });
}

export function useNotificationList(enabled: boolean, open: boolean) {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () =>
      apiGet<{ data: AdminNotification[]; pagination: { total: number } }>(
        '/admin/notifications?pageSize=20',
      ),
    enabled: enabled && open,
    refetchInterval: enabled && open ? NOTIFICATION_POLL_MS : false,
    refetchOnWindowFocus: enabled && open,
  });
}

export function useNotificationActions() {
  const qc = useQueryClient();
  const markRead = useMutation({
    mutationFn: (id: string) =>
      apiPatch<{ data: { id: string; read: boolean; readAt: string } }>(
        `/admin/notifications/${id}/read`,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: UNREAD_KEY });
      void qc.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
  const markAll = useMutation({
    mutationFn: () =>
      apiPatch<{ data: { markedCount: number } }>('/admin/notifications/read-all'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: UNREAD_KEY });
      void qc.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
  return { markRead, markAll };
}

/** Focus refresh helper for components that need an explicit window listener. */
export function useNotificationFocusRefresh(enabled: boolean) {
  const qc = useQueryClient();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    if (!enabled) return;
    const onFocus = () => {
      if (!mounted.current) return;
      void qc.invalidateQueries({ queryKey: UNREAD_KEY });
    };
    window.addEventListener('focus', onFocus);
    return () => {
      mounted.current = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, qc]);
}

export function useAdminNotificationsUi() {
  const admin = useAuthStore((s) => s.admin);
  const enabled = Boolean(admin);
  const [open, setOpen] = useState(false);
  const unread = useNotificationUnreadCount(enabled);
  const list = useNotificationList(enabled, open);
  const actions = useNotificationActions();
  useNotificationFocusRefresh(enabled);

  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  return {
    enabled,
    open,
    setOpen,
    toggle,
    close,
    unreadCount: unread.data ?? 0,
    unreadLoading: unread.isLoading,
    list,
    ...actions,
  };
}

export function formatUnreadBadge(count: number): string | null {
  if (count <= 0) return null;
  if (count > 99) return '99+';
  return String(count);
}

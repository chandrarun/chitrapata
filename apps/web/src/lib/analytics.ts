import { getAdminToken } from '../stores/authStore.ts';
import { getLanguage } from '../i18n/language.ts';

/**
 * Anonymous first-party page-view analytics.
 * Stores only a random visitor id (localStorage) and a per-tab session id (sessionStorage).
 * Disabled for admins, admin pages, and browsers that send Do Not Track / Global Privacy Control.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const ENDPOINT = `${API_BASE}/analytics/collect`;
const VISITOR_KEY = 'chitrapata.vid';
const SESSION_KEY = 'chitrapata.sid';
const SESSION_IDLE_MS = 30 * 60 * 1000;
const HEARTBEAT_MS = 30 * 1000;

type Current = { id: string; visibleMs: number; visibleSince: number | null };

let current: Current | null = null;
let heartbeat: number | null = null;
let listenersBound = false;
let lastTracked = { path: '', at: 0 };

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function optedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

function visitor(): { id: string; isNew: boolean } {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return { id: existing, isNew: false };
    const id = uuid();
    localStorage.setItem(VISITOR_KEY, id);
    return { id, isNew: true };
  } catch {
    return { id: uuid(), isNew: true };
  }
}

function session(): { id: string; isStart: boolean } {
  const now = Date.now();
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const [id, last] = raw.split('|');
      if (id && now - Number(last) < SESSION_IDLE_MS) {
        sessionStorage.setItem(SESSION_KEY, `${id}|${now}`);
        return { id, isStart: false };
      }
    }
    const id = uuid();
    sessionStorage.setItem(SESSION_KEY, `${id}|${now}`);
    return { id, isStart: true };
  } catch {
    return { id: uuid(), isStart: true };
  }
}

function send(payload: Record<string, unknown>): void {
  const body = JSON.stringify(payload);
  try {
    // text/plain keeps the cross-origin request "simple" (no CORS preflight).
    const blob = new Blob([body], { type: 'text/plain' });
    if (navigator.sendBeacon?.(ENDPOINT, blob)) return;
  } catch {
    /* fall through */
  }
  void fetch(ENDPOINT, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'text/plain' },
    keepalive: true,
    credentials: 'omit',
  }).catch(() => undefined);
}

function visibleMs(c: Current): number {
  return c.visibleMs + (c.visibleSince != null ? Date.now() - c.visibleSince : 0);
}

function flush(): void {
  if (!current) return;
  const ms = Math.round(visibleMs(current));
  if (ms < 500) return;
  let v: string | null = null;
  try {
    v = localStorage.getItem(VISITOR_KEY);
  } catch {
    /* ignore */
  }
  if (v) send({ t: 'time', id: current.id, v, d: ms });
}

function bindListeners(): void {
  if (listenersBound) return;
  listenersBound = true;
  document.addEventListener('visibilitychange', () => {
    if (!current) return;
    if (document.visibilityState === 'hidden') {
      if (current.visibleSince != null) {
        current.visibleMs += Date.now() - current.visibleSince;
        current.visibleSince = null;
      }
      flush();
    } else if (current.visibleSince == null) {
      current.visibleSince = Date.now();
      session();
    }
  });
  window.addEventListener('pagehide', flush);
}

/** Record a page view for `path` and start timing it. Call on every route change. */
export function trackPageView(path: string): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (path === lastTracked.path && now - lastTracked.at < 1500) return;
  lastTracked = { path, at: now };
  // Close out the previous page first so its time is attributed correctly.
  flush();
  current = null;
  if (heartbeat != null) window.clearInterval(heartbeat);
  heartbeat = null;

  if (path.startsWith('/admin') || getAdminToken() || optedOut()) return;

  bindListeners();
  const v = visitor();
  const s = session();
  const id = uuid();
  current = {
    id,
    visibleMs: 0,
    visibleSince: document.visibilityState === 'visible' ? Date.now() : null,
  };
  send({
    t: 'view',
    id,
    v: v.id,
    s: s.id,
    p: path,
    r: s.isStart ? document.referrer || null : null,
    l: getLanguage(),
    n: v.isNew,
  });
  heartbeat = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      session();
      flush();
    }
  }, HEARTBEAT_MS);
}

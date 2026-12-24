import { getAdminToken } from '../stores/authStore.ts';
import { markSlowRequest } from '../stores/serverStatusStore.ts';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiClientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function authHeaders(): Record<string, string> {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseError(res: Response): Promise<string> {
  let message = res.statusText;
  try {
    const bodyJson = (await res.json()) as { message?: string; error?: string };
    if (bodyJson.message) message = bodyJson.message;
    else if (bodyJson.error) message = bodyJson.error;
  } catch {
    /* ignore */
  }
  return message;
}

/** Statuses the free-tier host returns while the API is asleep or starting up. */
const WAKING_STATUSES = new Set([429, 502, 503, 504]);
const RETRY_DELAYS_MS = [2_000, 3_000, 5_000, 8_000, 10_000, 15_000, 20_000, 20_000];
const SLOW_REQUEST_MS = 4_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  let slowMarked = false;
  const slowTimer = setTimeout(() => {
    slowMarked = true;
    markSlowRequest(1);
  }, SLOW_REQUEST_MS);
  const unmark = () => {
    clearTimeout(slowTimer);
    if (slowMarked) markSlowRequest(-1);
  };

  try {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(`${API_BASE}${path}`, {
          ...init,
          headers: {
            Accept: 'application/json',
            ...authHeaders(),
            ...(init?.headers ?? {}),
          },
        });
      } catch (err) {
        // Network/CORS failure — typically the API host waking from sleep.
        if (attempt < RETRY_DELAYS_MS.length && !init?.signal?.aborted) {
          await sleep(RETRY_DELAYS_MS[attempt]!);
          continue;
        }
        throw err;
      }
      if (WAKING_STATUSES.has(res.status) && attempt < RETRY_DELAYS_MS.length) {
        await sleep(RETRY_DELAYS_MS[attempt]!);
        continue;
      }
      if (!res.ok) throw new ApiClientError(res.status, await parseError(res));
      return (await res.json()) as T;
    }
  } finally {
    unmark();
  }
}

export async function apiPost<T = unknown>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiClientError(res.status, await parseError(res));
  return res.json() as Promise<T>;
}

export async function apiPostForm<T = unknown>(path: string, form: FormData, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    ...init,
    headers: {
      Accept: 'application/json',
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
    body: form,
  });
  if (!res.ok) throw new ApiClientError(res.status, await parseError(res));
  return res.json() as Promise<T>;
}

export async function apiPatch<T = unknown>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PATCH',
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiClientError(res.status, await parseError(res));
  return res.json() as Promise<T>;
}

export async function apiDelete<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'DELETE',
    ...init,
    headers: {
      Accept: 'application/json',
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) throw new ApiClientError(res.status, await parseError(res));
  return res.json() as Promise<T>;
}

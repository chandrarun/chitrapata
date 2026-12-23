import { getAdminToken } from '../stores/authStore.ts';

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

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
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

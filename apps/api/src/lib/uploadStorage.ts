import fs from 'node:fs/promises';
import type { RequestHandler } from 'express';

/**
 * Optional Supabase Storage backing for admin uploads.
 * DB rows always keep the `/api/uploads/<folder>/<file>` form; when storage is configured the
 * file lives in the bucket under `<folder>/<file>` and `/api/uploads/*` redirects to it.
 */
// Read lazily: ESM imports are evaluated before main.ts runs dotenv.config().
function config() {
  return {
    supabaseUrl: process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '',
    serviceKey:
      process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
    bucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'uploads',
  };
}

export function remoteUploadsEnabled(): boolean {
  const { supabaseUrl, serviceKey } = config();
  return Boolean(supabaseUrl && serviceKey);
}

/** New-style `sb_secret_…` keys are not JWTs and must only be sent as `apikey`. */
function authHeaders(): Record<string, string> {
  const { serviceKey } = config();
  return serviceKey.startsWith('sb_')
    ? { apikey: serviceKey }
    : { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
}

const UPLOAD_PREFIX = '/api/uploads/';

function storageUrl(pathAfterObject: string): string {
  const { supabaseUrl, bucket } = config();
  return `${supabaseUrl}/storage/v1/object/${pathAfterObject.replace('{bucket}', bucket)}`;
}

function objectUrl(key: string): string {
  return storageUrl(`{bucket}/${key}`);
}

export function publicUploadUrl(key: string): string {
  return storageUrl(`public/{bucket}/${key}`);
}

/** `/api/uploads/posters/a.jpg` → `posters/a.jpg`; null for anything else. */
export function uploadKeyFromUrl(url: string): string | null {
  if (!url.startsWith(UPLOAD_PREFIX)) return null;
  const key = url.slice(UPLOAD_PREFIX.length);
  if (!key || key.includes('..')) return null;
  return key;
}

export async function putUploadObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const res = await fetch(objectUrl(key), {
    method: 'POST',
    headers: {
      ...authHeaders(),
      'Content-Type': contentType || 'application/octet-stream',
      'Cache-Control': 'max-age=604800',
      'x-upsert': 'true',
    },
    body,
  });
  if (!res.ok) {
    throw new Error(`Storage upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
}

/** Object names directly under `folder/` in the bucket. */
export async function listUploadObjects(folder: string): Promise<Set<string>> {
  const res = await fetch(storageUrl('list/{bucket}'), {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: folder, limit: 1000 }),
  });
  if (!res.ok) throw new Error(`Storage list failed (${res.status})`);
  const rows = (await res.json()) as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

/** Move multer temp files into the bucket. No-op when storage is not configured. */
export async function persistUploadedFiles(
  folder: string,
  files: Express.Multer.File[],
): Promise<void> {
  if (!remoteUploadsEnabled()) return;
  for (const file of files) {
    const body = await fs.readFile(file.path);
    await putUploadObject(`${folder}/${file.filename}`, body, file.mimetype);
    await fs.unlink(file.path).catch(() => undefined);
  }
}

/** Best-effort delete of a bucket object for an `/api/uploads/...` URL. */
export async function deleteRemoteUpload(url: string): Promise<void> {
  if (!remoteUploadsEnabled()) return;
  const key = uploadKeyFromUrl(url);
  if (!key) return;
  try {
    await fetch(storageUrl('{bucket}'), {
      method: 'DELETE',
      headers: {
        ...authHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [key] }),
    });
  } catch {
    /* ignore */
  }
}

/** Serves `/api/uploads/*` by redirecting to the public bucket URL. */
export const redirectToRemoteUpload: RequestHandler = (req, res) => {
  const key = uploadKeyFromUrl(`${UPLOAD_PREFIX}${req.path.replace(/^\/+/, '')}`);
  if (!key) {
    res.status(404).end();
    return;
  }
  res.set('Cache-Control', 'public, max-age=86400');
  res.redirect(302, publicUploadUrl(key));
};

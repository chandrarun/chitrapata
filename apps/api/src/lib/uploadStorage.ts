import fs from 'node:fs/promises';
import type { RequestHandler } from 'express';

/**
 * Optional Supabase Storage backing for admin uploads.
 * DB rows always keep the `/api/uploads/<folder>/<file>` form; when storage is configured the
 * file lives in the bucket under `<folder>/<file>` and `/api/uploads/*` redirects to it.
 */
const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'uploads';

export const remoteUploadsEnabled = Boolean(supabaseUrl && serviceKey);

const UPLOAD_PREFIX = '/api/uploads/';

function objectUrl(key: string): string {
  return `${supabaseUrl}/storage/v1/object/${bucket}/${key}`;
}

export function publicUploadUrl(key: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${key}`;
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
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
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

/** Move multer temp files into the bucket. No-op when storage is not configured. */
export async function persistUploadedFiles(
  folder: string,
  files: Express.Multer.File[],
): Promise<void> {
  if (!remoteUploadsEnabled) return;
  for (const file of files) {
    const body = await fs.readFile(file.path);
    await putUploadObject(`${folder}/${file.filename}`, body, file.mimetype);
    await fs.unlink(file.path).catch(() => undefined);
  }
}

/** Best-effort delete of a bucket object for an `/api/uploads/...` URL. */
export async function deleteRemoteUpload(url: string): Promise<void> {
  if (!remoteUploadsEnabled) return;
  const key = uploadKeyFromUrl(url);
  if (!key) return;
  try {
    await fetch(`${supabaseUrl}/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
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

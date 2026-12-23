/**
 * One-off: copy local uploads (apps/api/uploads or UPLOADS_DIR) into the Supabase Storage bucket,
 * keeping the same `<folder>/<file>` keys so existing `/api/uploads/...` URLs keep working.
 *
 *   pnpm --filter @chitrapata/api uploads:push
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const { listUploadObjects, putUploadObject, remoteUploadsEnabled } = await import(
  '../lib/uploadStorage.js'
);

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
};

if (!remoteUploadsEnabled()) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.');
  process.exit(1);
}

const root = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim())
  : path.resolve(__dirname, '../../uploads');

async function withRetry(label: string, fn: () => Promise<void>, attempts = 4): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      await fn();
      return;
    } catch (e) {
      if (i >= attempts) throw e;
      console.warn(`retry ${i}/${attempts - 1} for ${label}: ${e instanceof Error ? e.message : e}`);
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
}

let count = 0;
let skipped = 0;
for (const folder of ['posters', 'people', 'scripts']) {
  const dir = path.join(root, folder);
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  const existing = await listUploadObjects(folder);
  for (const name of names) {
    const full = path.join(dir, name);
    if (!(await fs.stat(full)).isFile()) continue;
    if (existing.has(name)) {
      skipped += 1;
      continue;
    }
    const type = CONTENT_TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream';
    const body = await fs.readFile(full);
    await withRetry(`${folder}/${name}`, () => putUploadObject(`${folder}/${name}`, body, type));
    count += 1;
    console.log(`uploaded ${folder}/${name}`);
  }
}
console.log(`Done — ${count} uploaded, ${skipped} already in bucket (from ${root})`);

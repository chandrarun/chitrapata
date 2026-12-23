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

const { putUploadObject, remoteUploadsEnabled } = await import('../lib/uploadStorage.js');

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
};

if (!remoteUploadsEnabled) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.');
  process.exit(1);
}

const root = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim())
  : path.resolve(__dirname, '../../uploads');

let count = 0;
for (const folder of ['posters', 'people', 'scripts']) {
  const dir = path.join(root, folder);
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  for (const name of names) {
    const full = path.join(dir, name);
    if (!(await fs.stat(full)).isFile()) continue;
    const type = CONTENT_TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream';
    await putUploadObject(`${folder}/${name}`, await fs.readFile(full), type);
    count += 1;
    console.log(`uploaded ${folder}/${name}`);
  }
}
console.log(`Done — ${count} file(s) pushed from ${root}`);

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { AdminRole, PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

async function main() {
  const username = (process.env.ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim() || 'chitrapata-admin';
  const displayName = process.env.ADMIN_DISPLAY_NAME?.trim() || 'Chitrapata Admin';
  const email = process.env.ADMIN_EMAIL?.trim() || `${username}@chitrapata.local`;
  const passwordHash = await hashPassword(password);

  const byUser = await prisma.adminUser.findUnique({ where: { username } });
  if (byUser) {
    await prisma.adminUser.update({
      where: { id: byUser.id },
      data: { passwordHash, displayName, role: AdminRole.ADMIN },
    });
    console.log(`updated password for ${username}`);
    return;
  }

  const byEmail = await prisma.adminUser.findUnique({ where: { email } });
  if (byEmail) {
    await prisma.adminUser.update({
      where: { id: byEmail.id },
      data: { username, passwordHash, displayName, role: AdminRole.ADMIN },
    });
    console.log(`linked ${email} → ${username}`);
    return;
  }

  // Prefer renaming the first pending/legacy account to admin
  const first = await prisma.adminUser.findFirst({ orderBy: { createdAt: 'asc' } });
  if (first) {
    await prisma.adminUser.update({
      where: { id: first.id },
      data: { username, email, passwordHash, displayName, role: AdminRole.ADMIN },
    });
    console.log(`promoted ${first.email} → ${username}`);
    return;
  }

  await prisma.adminUser.create({
    data: { username, email, displayName, role: AdminRole.ADMIN, passwordHash },
  });
  console.log(`created ${username}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { Router } from 'express';
import { z } from 'zod';
import { AdminRole } from '@prisma/client';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  hashPassword,
  requireAdmin,
  signAdminToken,
  verifyPassword,
  type AuthedRequest,
} from '../middleware/auth.js';

export const authRouter = Router();

const loginBody = z.object({
  username: z.string().min(1).max(80),
  password: z.string().min(1).max(200),
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = loginBody.parse(req.body ?? {});
    const username = body.username.trim().toLowerCase();
    const user = await prisma.adminUser.findUnique({ where: { username } });
    if (!user?.passwordHash) throw new HttpError(401, 'Invalid username or password');
    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) throw new HttpError(401, 'Invalid username or password');

    const token = signAdminToken({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    res.json({
      data: {
        token,
        admin: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAdmin, async (req, res, next) => {
  try {
    const auth = (req as AuthedRequest).admin!;
    const user = await prisma.adminUser.findUnique({ where: { id: auth.sub } });
    if (!user) throw new HttpError(401, 'Admin account not found');
    res.json({
      data: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  // Stateless token — client discards it
  res.json({ ok: true });
});

/** Create default admin from env if none exist (no public signup). */
export async function ensureDefaultAdmin() {
  const username = (process.env.ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim() || 'chitrapata-admin';
  const displayName = process.env.ADMIN_DISPLAY_NAME?.trim() || 'Chitrapata Admin';
  const email = process.env.ADMIN_EMAIL?.trim() || `${username}@chitrapata.local`;

  const existing = await prisma.adminUser.findUnique({ where: { username } });
  if (existing) {
    if (!existing.passwordHash || existing.passwordHash === 'pending') {
      await prisma.adminUser.update({
        where: { id: existing.id },
        data: { passwordHash: await hashPassword(password), role: AdminRole.ADMIN },
      });
      console.log(`[auth] Reset password for admin “${username}”`);
    }
    return { created: false as const, username };
  }

  // Also heal any leftover pending hashes from older seeds
  const pending = await prisma.adminUser.findMany({
    where: { OR: [{ passwordHash: 'pending' }, { passwordHash: '' }] },
  });
  for (const row of pending) {
    await prisma.adminUser.update({
      where: { id: row.id },
      data: { passwordHash: await hashPassword(password) },
    });
  }

  const passwordHash = await hashPassword(password);
  try {
    await prisma.adminUser.create({
      data: {
        username,
        email,
        displayName,
        role: AdminRole.ADMIN,
        passwordHash,
      },
    });
  } catch {
    // email unique conflict — attach username to that row
    const byEmail = await prisma.adminUser.findUnique({ where: { email } });
    if (byEmail) {
      await prisma.adminUser.update({
        where: { id: byEmail.id },
        data: { username, passwordHash, displayName, role: AdminRole.ADMIN },
      });
      console.log(`[auth] Linked admin username “${username}” to existing account`);
      return { created: false as const, username };
    }
    throw new Error('Could not create admin user');
  }

  console.log(`[auth] Created default admin “${username}” (change ADMIN_PASSWORD in .env for production)`);
  return { created: true as const, username };
}

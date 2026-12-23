import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { AdminRole } from '@prisma/client';
import { HttpError } from './errorHandler.js';

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type AdminTokenPayload = {
  sub: string;
  username: string;
  role: AdminRole;
  exp: number;
};

function sessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  // Local-dev fallback — set ADMIN_SESSION_SECRET in production
  return 'chitrapata-local-admin-secret';
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return b.toString('base64url');
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s, 'base64url');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = fromB64url(parts[1]!);
  const expected = fromB64url(parts[2]!);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const full: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = b64url(JSON.stringify(full));
  const sig = crypto.createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', sessionSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(fromB64url(body).toString('utf8')) as AdminTokenPayload;
    if (!payload?.sub || !payload.username || !payload.exp) return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export type AuthedRequest = Request & {
  admin?: AdminTokenPayload;
};

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const raw =
    header?.startsWith('Bearer ')
      ? header.slice(7).trim()
      : typeof req.headers['x-admin-token'] === 'string'
        ? req.headers['x-admin-token']
        : '';
  if (!raw) {
    next(new HttpError(401, 'Admin login required'));
    return;
  }
  const payload = verifyAdminToken(raw);
  if (!payload) {
    next(new HttpError(401, 'Invalid or expired admin session'));
    return;
  }
  (req as AuthedRequest).admin = payload;
  next();
}

/** Allow GET through; require admin for mutating methods. */
export function requireAdminForMutations(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  requireAdmin(req, res, next);
}

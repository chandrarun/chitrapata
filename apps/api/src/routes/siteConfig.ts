import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import { verifyAdminToken } from '../middleware/auth.js';

const CONFIG_KEY = 'site_pages';

const DEFAULT_PAGES = {
  movies: true,
  filmmaking: true,
  news: true,
  people: true,
  scripts: true,
  calendar: true,
  search: true,
  contact: true,
  theatres: false,
};

export type SitePage = keyof typeof DEFAULT_PAGES;
export type SitePages = Record<SitePage, boolean>;

const PAGE_KEYS = Object.keys(DEFAULT_PAGES) as SitePage[];

let cached: SitePages | null = null;

async function loadPages(): Promise<SitePages> {
  if (cached) return cached;
  const row = await prisma.intelligenceConfig.findUnique({ where: { key: CONFIG_KEY } });
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  const pages: SitePages = { ...DEFAULT_PAGES };
  for (const key of PAGE_KEYS) {
    if (typeof stored[key] === 'boolean') pages[key] = stored[key];
  }
  cached = pages;
  return pages;
}

export const siteConfigRouter = Router();

siteConfigRouter.get('/', async (_req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ data: { pages: await loadPages() } });
  } catch (err) {
    next(err);
  }
});

export const adminSiteConfigRouter = Router();

adminSiteConfigRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: { pages: await loadPages() } });
  } catch (err) {
    next(err);
  }
});

adminSiteConfigRouter.patch('/', async (req, res, next) => {
  try {
    const body = z
      .object({ pages: z.record(z.enum(PAGE_KEYS as [SitePage, ...SitePage[]]), z.boolean()) })
      .parse(req.body ?? {});
    const pages: SitePages = { ...(await loadPages()), ...body.pages };
    await prisma.intelligenceConfig.upsert({
      where: { key: CONFIG_KEY },
      create: { key: CONFIG_KEY, value: pages },
      update: { value: pages },
    });
    cached = pages;
    res.json({ data: { pages } });
  } catch (err) {
    next(err);
  }
});

/** Hides an API section from visitors while its page is disabled; admins keep access. */
export function requireSitePage(page: SitePage) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const pages = await loadPages();
      if (pages[page]) {
        next();
        return;
      }
      const header = req.headers.authorization;
      if (header?.startsWith('Bearer ') && verifyAdminToken(header.slice(7).trim())) {
        next();
        return;
      }
      next(new HttpError(404, 'Not found'));
    } catch (err) {
      next(err);
    }
  };
}

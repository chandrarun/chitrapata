import express, { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';

/**
 * First-party, anonymous page-view analytics.
 *
 * The browser sends beacons as text/plain so cross-origin requests stay "simple" (no CORS
 * preflight). Nothing personal is stored: no IP address, no cookie, no account link — only a
 * random visitor id kept in the visitor's own browser storage.
 */
export const analyticsRouter = Router();
export const adminAnalyticsRouter = Router();

const MAX_DURATION_MS = 30 * 60 * 1000;
const RETENTION_DAYS = 400;
const TZ = 'Asia/Kolkata';

const BOT_UA =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|uptimerobot|monitor|curl|wget|python|axios|node-fetch|go-http|java\/|facebookexternalhit|embedly/i;

const idSchema = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);

const collectBody = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('view'),
    id: idSchema,
    v: idSchema,
    s: idSchema,
    p: z.string().min(1).max(300).startsWith('/'),
    r: z.string().max(500).nullish(),
    l: z.string().max(10).nullish(),
    n: z.boolean().optional(),
  }),
  z.object({
    t: z.literal('time'),
    id: idSchema,
    v: idSchema,
    d: z.number().int().min(0),
  }),
]);

/** Site section + entity for a path. Mirrors the routes in apps/web/src/App.tsx. */
export function classifyPath(path: string): { section: string; entitySlug: string | null } {
  const parts = path.split('?')[0]!.split('/').filter(Boolean);
  const [first, second, third] = parts;
  if (!first) return { section: 'home', entitySlug: null };
  const detail = second ? decodeURIComponent(second) : null;
  switch (first) {
    case 'movies':
    case 'news':
    case 'people':
    case 'gallery':
    case 'scripts':
      return { section: first, entitySlug: detail };
    case 'calendar':
    case 'search':
      return { section: first, entitySlug: null };
    case 'filmmaking':
      if (second === 'video') return { section: 'filmmaking', entitySlug: third ? `video/${third}` : null };
      return { section: 'filmmaking', entitySlug: detail };
    case 'more':
    case 'contact':
    case 'privacy':
    case 'terms':
      return { section: 'info', entitySlug: first };
    default:
      return { section: 'other', entitySlug: null };
  }
}

function parseUserAgent(ua: string): { device: string; browser: string; os: string } {
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)
    ? 'tablet'
    : /Mobi|iPhone|iPod|Android|Opera Mini|IEMobile/i.test(ua)
      ? 'mobile'
      : 'desktop';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Other';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Other';
  return { device, browser, os };
}

function referrerHost(raw: string | null | undefined, siteHost: string | null): string | null {
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '');
    if (!host || host === siteHost) return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

analyticsRouter.post(
  '/collect',
  express.text({ type: ['text/plain', 'application/json'], limit: '4kb' }),
  async (req, res) => {
    // Always 204: beacons never read the response, and errors must not surface to visitors.
    res.status(204).end();
    try {
      const ua = req.get('user-agent') ?? '';
      if (!ua || BOT_UA.test(ua)) return;
      const raw = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const parsed = collectBody.safeParse(raw);
      if (!parsed.success) return;
      const body = parsed.data;

      if (body.t === 'view') {
        if (body.p.startsWith('/admin')) return;
        const { section, entitySlug } = classifyPath(body.p);
        const { device, browser, os } = parseUserAgent(ua);
        let siteHost: string | null = null;
        try {
          siteHost = new URL(req.get('origin') ?? '').hostname.replace(/^www\./, '');
        } catch {
          /* no origin header */
        }
        await prisma.analyticsPageView.upsert({
          where: { id: body.id },
          update: {},
          create: {
            id: body.id,
            visitorId: body.v,
            sessionId: body.s,
            path: body.p.split('?')[0]!.slice(0, 300),
            section,
            entitySlug: entitySlug?.slice(0, 200) ?? null,
            referrerHost: referrerHost(body.r, siteHost),
            device,
            browser,
            os,
            language: body.l ?? null,
            isNewVisitor: Boolean(body.n),
          },
        });
      } else {
        const d = Math.min(body.d, MAX_DURATION_MS);
        await prisma.$executeRaw`
          UPDATE "AnalyticsPageView"
          SET "durationMs" = GREATEST("durationMs", ${d}), "lastSeenAt" = NOW()
          WHERE "id" = ${body.id} AND "visitorId" = ${body.v}
            AND "createdAt" > NOW() - INTERVAL '6 hours'`;
      }
    } catch (err) {
      console.warn('[analytics] collect failed', err instanceof Error ? err.message : err);
    }
  },
);

/** Delete page views older than the retention window. Safe to call repeatedly. */
export async function pruneAnalytics(): Promise<number> {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const r = await prisma.analyticsPageView.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return r.count;
}

// ── Admin reporting ─────────────────────────────────────────────────────────

const ALLOWED_DAYS = new Set([1, 7, 30, 90, 365]);

function rangeFromQuery(q: Record<string, unknown>): { days: number; since: Date; prevSince: Date } {
  const n = Number(q.days ?? 30);
  const days = ALLOWED_DAYS.has(n) ? n : 30;
  const ms = days * 24 * 60 * 60 * 1000;
  const now = Date.now();
  return { days, since: new Date(now - ms), prevSince: new Date(now - 2 * ms) };
}

type TotalsRow = {
  views: number;
  visitors: number;
  sessions: number;
  new_visitors: number;
  total_ms: number;
  bounces: number;
};

async function totals(from: Date, to: Date) {
  const [row] = await prisma.$queryRaw<TotalsRow[]>`
    WITH v AS (
      SELECT * FROM "AnalyticsPageView" WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    ), s AS (
      SELECT "sessionId", COUNT(*) AS c FROM v GROUP BY 1
    )
    SELECT
      (SELECT COUNT(*) FROM v)::int AS views,
      (SELECT COUNT(DISTINCT "visitorId") FROM v)::int AS visitors,
      (SELECT COUNT(*) FROM s)::int AS sessions,
      (SELECT COUNT(DISTINCT "visitorId") FROM v WHERE "isNewVisitor")::int AS new_visitors,
      (SELECT COALESCE(SUM("durationMs"), 0) FROM v)::float8 AS total_ms,
      (SELECT COUNT(*) FROM s WHERE c = 1)::int AS bounces`;
  const r = row ?? { views: 0, visitors: 0, sessions: 0, new_visitors: 0, total_ms: 0, bounces: 0 };
  return {
    pageViews: r.views,
    visitors: r.visitors,
    newVisitors: r.new_visitors,
    returningVisitors: Math.max(0, r.visitors - r.new_visitors),
    sessions: r.sessions,
    totalTimeMs: r.total_ms,
    avgSessionMs: r.sessions ? r.total_ms / r.sessions : 0,
    avgTimePerPageMs: r.views ? r.total_ms / r.views : 0,
    pagesPerSession: r.sessions ? r.views / r.sessions : 0,
    bounceRate: r.sessions ? r.bounces / r.sessions : 0,
  };
}

function istDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

adminAnalyticsRouter.get('/overview', async (req, res, next) => {
  try {
    const { days, since, prevSince } = rangeFromQuery(req.query);
    const now = new Date();
    const live = new Date(now.getTime() - 5 * 60 * 1000);
    const window = Prisma.sql`"createdAt" >= ${since}`;

    const [
      current,
      previous,
      daily,
      sections,
      topPages,
      landingPages,
      referrers,
      devices,
      browsers,
      oses,
      languages,
      hourly,
      topMovies,
      topPeople,
      topNews,
      liveRows,
    ] = await Promise.all([
      totals(since, now),
      totals(prevSince, since),
      prisma.$queryRaw<{ day: string; visitors: number; views: number; sessions: number; total_ms: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
               COUNT(DISTINCT "visitorId")::int AS visitors, COUNT(*)::int AS views,
               COUNT(DISTINCT "sessionId")::int AS sessions, COALESCE(SUM("durationMs"),0)::float8 AS total_ms
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ section: string; views: number; visitors: number; total_ms: number; avg_ms: number }[]>`
        SELECT "section", COUNT(*)::int AS views, COUNT(DISTINCT "visitorId")::int AS visitors,
               COALESCE(SUM("durationMs"),0)::float8 AS total_ms, COALESCE(AVG("durationMs"),0)::float8 AS avg_ms
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY total_ms DESC, views DESC`,
      prisma.$queryRaw<{ path: string; section: string; views: number; visitors: number; avg_ms: number }[]>`
        SELECT "path", MIN("section") AS section, COUNT(*)::int AS views,
               COUNT(DISTINCT "visitorId")::int AS visitors, COALESCE(AVG("durationMs"),0)::float8 AS avg_ms
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY views DESC LIMIT 20`,
      prisma.$queryRaw<{ path: string; sessions: number }[]>`
        SELECT "path", COUNT(*)::int AS sessions FROM (
          SELECT DISTINCT ON ("sessionId") "sessionId", "path"
          FROM "AnalyticsPageView" WHERE ${window} ORDER BY "sessionId", "createdAt"
        ) e GROUP BY 1 ORDER BY sessions DESC LIMIT 10`,
      prisma.$queryRaw<{ source: string; sessions: number }[]>`
        SELECT COALESCE("referrerHost", '(direct)') AS source, COUNT(*)::int AS sessions FROM (
          SELECT DISTINCT ON ("sessionId") "sessionId", "referrerHost"
          FROM "AnalyticsPageView" WHERE ${window} ORDER BY "sessionId", "createdAt"
        ) e GROUP BY 1 ORDER BY sessions DESC LIMIT 12`,
      prisma.$queryRaw<{ label: string; visitors: number }[]>`
        SELECT "device" AS label, COUNT(DISTINCT "visitorId")::int AS visitors
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY visitors DESC`,
      prisma.$queryRaw<{ label: string; visitors: number }[]>`
        SELECT COALESCE("browser",'Other') AS label, COUNT(DISTINCT "visitorId")::int AS visitors
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY visitors DESC`,
      prisma.$queryRaw<{ label: string; visitors: number }[]>`
        SELECT COALESCE("os",'Other') AS label, COUNT(DISTINCT "visitorId")::int AS visitors
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY visitors DESC`,
      prisma.$queryRaw<{ label: string; visitors: number }[]>`
        SELECT COALESCE("language",'unknown') AS label, COUNT(DISTINCT "visitorId")::int AS visitors
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY visitors DESC`,
      prisma.$queryRaw<{ hour: number; views: number; visitors: number }[]>`
        SELECT EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})::int AS hour,
               COUNT(*)::int AS views, COUNT(DISTINCT "visitorId")::int AS visitors
        FROM "AnalyticsPageView" WHERE ${window} GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ slug: string; title: string | null; views: number; visitors: number; total_ms: number }[]>`
        SELECT a."entitySlug" AS slug, m."titleEn" AS title, COUNT(*)::int AS views,
               COUNT(DISTINCT a."visitorId")::int AS visitors, COALESCE(SUM(a."durationMs"),0)::float8 AS total_ms
        FROM "AnalyticsPageView" a LEFT JOIN "Movie" m ON m."slug" = a."entitySlug"
        WHERE a."createdAt" >= ${since} AND a."section" = 'movies' AND a."entitySlug" IS NOT NULL
        GROUP BY 1, 2 ORDER BY views DESC LIMIT 10`,
      prisma.$queryRaw<{ slug: string; title: string | null; views: number; visitors: number; total_ms: number }[]>`
        SELECT a."entitySlug" AS slug, p."nameEn" AS title, COUNT(*)::int AS views,
               COUNT(DISTINCT a."visitorId")::int AS visitors, COALESCE(SUM(a."durationMs"),0)::float8 AS total_ms
        FROM "AnalyticsPageView" a LEFT JOIN "Person" p ON p."slug" = a."entitySlug"
        WHERE a."createdAt" >= ${since} AND a."section" = 'people' AND a."entitySlug" IS NOT NULL
        GROUP BY 1, 2 ORDER BY views DESC LIMIT 10`,
      prisma.$queryRaw<{ slug: string; title: string | null; views: number; visitors: number; total_ms: number }[]>`
        SELECT a."entitySlug" AS slug, n."headlineEn" AS title, COUNT(*)::int AS views,
               COUNT(DISTINCT a."visitorId")::int AS visitors, COALESCE(SUM(a."durationMs"),0)::float8 AS total_ms
        FROM "AnalyticsPageView" a LEFT JOIN "NewsArticle" n ON n."slug" = a."entitySlug"
        WHERE a."createdAt" >= ${since} AND a."section" = 'news' AND a."entitySlug" IS NOT NULL
        GROUP BY 1, 2 ORDER BY views DESC LIMIT 10`,
      prisma.$queryRaw<{ path: string; visitors: number }[]>`
        SELECT "path", COUNT(DISTINCT "visitorId")::int AS visitors FROM (
          SELECT DISTINCT ON ("visitorId") "visitorId", "path"
          FROM "AnalyticsPageView" WHERE "lastSeenAt" >= ${live} ORDER BY "visitorId", "lastSeenAt" DESC
        ) l GROUP BY 1 ORDER BY visitors DESC`,
    ]);

    // Fill days with no traffic so the chart has a continuous axis.
    const byDay = new Map(daily.map((d) => [d.day, d]));
    const series: { day: string; visitors: number; views: number; sessions: number; totalTimeMs: number }[] = [];
    const span = Math.max(1, days);
    for (let i = span - 1; i >= 0; i--) {
      const key = istDayKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000));
      const d = byDay.get(key);
      series.push({
        day: key,
        visitors: d?.visitors ?? 0,
        views: d?.views ?? 0,
        sessions: d?.sessions ?? 0,
        totalTimeMs: d?.total_ms ?? 0,
      });
    }

    const hours = Array.from({ length: 24 }, (_, h) => {
      const r = hourly.find((x) => x.hour === h);
      return { hour: h, views: r?.views ?? 0, visitors: r?.visitors ?? 0 };
    });

    const mapEntity = (rows: { slug: string; title: string | null; views: number; visitors: number; total_ms: number }[]) =>
      rows.map((r) => ({
        slug: r.slug,
        title: r.title ?? r.slug,
        views: r.views,
        visitors: r.visitors,
        totalTimeMs: r.total_ms,
      }));

    res.json({
      data: {
        range: { days, since: since.toISOString(), until: now.toISOString(), timezone: TZ },
        totals: current,
        previous,
        live: {
          visitors: liveRows.reduce((n, r) => n + r.visitors, 0),
          pages: liveRows.slice(0, 10),
        },
        daily: series,
        sections: sections.map((s) => ({
          section: s.section,
          views: s.views,
          visitors: s.visitors,
          totalTimeMs: s.total_ms,
          avgTimeMs: s.avg_ms,
        })),
        topPages: topPages.map((p) => ({
          path: p.path,
          section: p.section,
          views: p.views,
          visitors: p.visitors,
          avgTimeMs: p.avg_ms,
        })),
        landingPages,
        referrers,
        devices,
        browsers,
        operatingSystems: oses,
        languages,
        hourly: hours,
        topMovies: mapEntity(topMovies),
        topPeople: mapEntity(topPeople),
        topNews: mapEntity(topNews),
      },
    });
  } catch (err) {
    next(err);
  }
});

const activityQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  before: z.string().datetime().optional(),
  section: z.string().max(40).optional(),
  visitorId: idSchema.optional(),
});

/** Recent page views, newest first — the activity log. Cursor-paginated by `before`. */
adminAnalyticsRouter.get('/activity', async (req, res, next) => {
  try {
    const q = activityQuery.parse(req.query);
    const rows = await prisma.analyticsPageView.findMany({
      where: {
        ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
        ...(q.section ? { section: q.section } : {}),
        ...(q.visitorId ? { visitorId: q.visitorId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: q.limit,
    });

    const slugsFor = (section: string) =>
      [...new Set(rows.filter((r) => r.section === section && r.entitySlug).map((r) => r.entitySlug!))];
    const [movies, people, news] = await Promise.all([
      prisma.movie.findMany({ where: { slug: { in: slugsFor('movies') } }, select: { slug: true, titleEn: true } }),
      prisma.person.findMany({ where: { slug: { in: slugsFor('people') } }, select: { slug: true, nameEn: true } }),
      prisma.newsArticle.findMany({
        where: { slug: { in: slugsFor('news') } },
        select: { slug: true, headlineEn: true },
      }),
    ]);
    const titles = new Map<string, string>([
      ...movies.map((m) => [`movies:${m.slug}`, m.titleEn] as const),
      ...people.map((p) => [`people:${p.slug}`, p.nameEn] as const),
      ...news.map((n) => [`news:${n.slug}`, n.headlineEn] as const),
    ]);

    res.json({
      data: rows.map((r) => ({
        id: r.id,
        visitorId: r.visitorId,
        sessionId: r.sessionId,
        path: r.path,
        section: r.section,
        title: r.entitySlug ? (titles.get(`${r.section}:${r.entitySlug}`) ?? null) : null,
        referrerHost: r.referrerHost,
        device: r.device,
        browser: r.browser,
        os: r.os,
        language: r.language,
        isNewVisitor: r.isNewVisitor,
        durationMs: r.durationMs,
        createdAt: r.createdAt,
        lastSeenAt: r.lastSeenAt,
      })),
      nextBefore: rows.length === q.limit ? rows[rows.length - 1]!.createdAt.toISOString() : null,
    });
  } catch (err) {
    next(err);
  }
});

/** One visitor's history: first/last seen, totals, and sessions with their page trail. */
adminAnalyticsRouter.get('/visitors/:visitorId', async (req, res, next) => {
  try {
    const visitorId = idSchema.parse(req.params.visitorId);
    const views = await prisma.analyticsPageView.findMany({
      where: { visitorId },
      orderBy: { createdAt: 'asc' },
      take: 1000,
    });
    if (!views.length) throw new HttpError(404, 'Visitor not found');

    const sessions = new Map<string, typeof views>();
    for (const v of views) {
      const list = sessions.get(v.sessionId) ?? [];
      list.push(v);
      sessions.set(v.sessionId, list);
    }
    const first = views[0]!;
    const last = views[views.length - 1]!;
    res.json({
      data: {
        visitorId,
        firstSeen: first.createdAt,
        lastSeen: last.lastSeenAt,
        device: last.device,
        browser: last.browser,
        os: last.os,
        pageViews: views.length,
        totalTimeMs: views.reduce((n, v) => n + v.durationMs, 0),
        sessions: [...sessions.entries()]
          .map(([id, list]) => ({
            sessionId: id,
            startedAt: list[0]!.createdAt,
            referrerHost: list[0]!.referrerHost,
            totalTimeMs: list.reduce((n, v) => n + v.durationMs, 0),
            pages: list.map((v) => ({
              path: v.path,
              section: v.section,
              durationMs: v.durationMs,
              at: v.createdAt,
            })),
          }))
          .reverse(),
      },
    });
  } catch (err) {
    next(err);
  }
});

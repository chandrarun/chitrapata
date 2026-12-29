import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { prisma } from './prisma.js';
import { moviesRouter } from './routes/movies.js';
import { peopleRouter } from './routes/people.js';
import { newsRouter } from './routes/news.js';
import { galleryRouter } from './routes/gallery.js';
import { calendarRouter } from './routes/calendar.js';
import { searchRouter } from './routes/search.js';
import { statsRouter } from './routes/stats.js';
import { intelligenceRouter } from './routes/intelligence.js';
import { theatresRouter } from './routes/theatres.js';
import { scriptsRouter } from './routes/scripts.js';
import { adminRouter, uploadsRoot } from './routes/admin.js';
import { redirectToRemoteUpload, remoteUploadsEnabled } from './lib/uploadStorage.js';
import { adminSocialRouter } from './routes/adminSocial.js';
import { adminFilmmakingRouter } from './routes/adminFilmmaking.js';
import { adminNewsAgentRouter } from './routes/adminNewsAgent.js';
import { adminAgentsRouter } from './routes/adminAgents.js';
import { notificationsRouter } from './routes/notifications.js';
import { filmmakingRouter } from './routes/filmmaking.js';
import { analyticsRouter, adminAnalyticsRouter, pruneAnalytics } from './routes/analytics.js';
import { authRouter, ensureDefaultAdmin } from './routes/auth.js';
import { adminTheatresRouter } from './routes/adminTheatres.js';
import { adminSiteConfigRouter, requireSitePage, siteConfigRouter } from './routes/siteConfig.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requireAdmin, requireAdminForMutations } from './middleware/auth.js';
import {
  currentTargetPeriod,
  runMonthlyIntelligence,
  runDailyIntelligence,
  parseDailyScheduleFromEnv,
  istHour,
  istMinute,
  istDateString,
  runSocialAccountHealthCheck,
  scheduleNewsAgentRuns,
  ensureAgentConfigurations,
  AgentDisabledError,
  AgentConfigUnavailableError,
  type DailyPhase,
} from '@chitrapata/intelligence';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const port = Number(process.env.API_PORT ?? process.env.PORT ?? 3001);
const configuredOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
const isDev = (process.env.NODE_ENV ?? 'development') !== 'production';

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const allowed = configuredOrigin.split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.includes(origin) || allowed.includes('*')) return true;
  if (!isDev) return false;
  // Dev: allow phone/LAN access to Vite (same Wi‑Fi)
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(u.hostname)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(u.hostname)) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(u.hostname)) return true;
  } catch {
    return false;
  }
  return false;
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) callback(null, true);
      else callback(new Error(`CORS blocked: ${origin}`));
    },
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chitrapata-api', phase: 1 });
});

app.use('/api/auth', authRouter);
app.use(
  '/api/uploads',
  remoteUploadsEnabled()
    ? redirectToRemoteUpload
    : express.static(uploadsRoot, { fallthrough: false, maxAge: '7d' }),
);

// Admin CMS — login required (no public signup)
app.use('/api/admin/social', requireAdmin, adminSocialRouter);
app.use('/api/admin/filmmaking', requireAdmin, adminFilmmakingRouter);
app.use('/api/admin/news-agent', requireAdmin, adminNewsAgentRouter);
app.use('/api/admin/agents', requireAdmin, adminAgentsRouter);
app.use('/api/admin/notifications', requireAdmin, notificationsRouter);
app.use('/api/admin/analytics', requireAdmin, adminAnalyticsRouter);
app.use('/api/admin/theatres', requireAdmin, adminTheatresRouter);
app.use('/api/admin/site-config', requireAdmin, adminSiteConfigRouter);
app.use('/api/admin', requireAdmin, adminRouter);

app.use('/api/site-config', siteConfigRouter);

app.use('/api/movies', moviesRouter);
app.use('/api/people', peopleRouter);
app.use('/api/news', newsRouter);
app.use('/api/gallery', galleryRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/search', searchRouter);
app.use('/api/stats', statsRouter);
app.use('/api/intelligence', requireAdminForMutations, intelligenceRouter);
app.use('/api/theatres', requireSitePage('theatres'), theatresRouter);
app.use('/api/scripts', scriptsRouter);
app.use('/api/filmmaking', filmmakingRouter);
app.use('/api/analytics', analyticsRouter);

const dailyFired = new Set<string>();

const CRON_DAILY_JOBS: Record<string, DailyPhase> = {
  discovery: 'DAILY_RELEASE_DISCOVERY',
  verification: 'DAILY_RELEASE_VERIFICATION',
  theatre: 'DAILY_THEATRE_VERIFICATION',
  reconciliation: 'DAILY_RECONCILIATION',
};

/**
 * External scheduler hook (e.g. GitHub Actions) for hosts that may sleep and miss the in-process
 * timers. Shares `dailyFired` with the timers so a phase runs at most once per IST day per process.
 */
app.post('/api/cron/run', (req, res) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.get('x-cron-secret') !== secret) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const job = String(req.query.job ?? '');
  const phase = CRON_DAILY_JOBS[job];
  if (!phase) {
    res.status(400).json({ error: `Unknown job "${job}"`, jobs: Object.keys(CRON_DAILY_JOBS) });
    return;
  }
  const date = istDateString();
  const key = `${date}:${phase}`;
  if (dailyFired.has(key)) {
    res.json({ ok: true, phase, date, skipped: 'already ran today' });
    return;
  }
  dailyFired.add(key);
  res.status(202).json({ ok: true, phase, date, started: true });
  console.log(`[intelligence] Cron trigger: starting ${phase} for ${date}…`);
  void runDailyIntelligence(prisma, { phase, targetDate: date, triggerType: 'scheduled' }).catch(
    (e) => {
      if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
        console.warn(`[intelligence] ${phase} skipped: ${e.message}`);
      } else {
        console.error(`[intelligence] ${phase} failed`, e);
        dailyFired.delete(key);
      }
    },
  );
});

app.use(errorHandler);

function parseIntervalDays(): number {
  const raw = Number(process.env.INTELLIGENCE_INTERVAL_DAYS ?? 30);
  if (raw === 10 || raw === 30) return raw;
  console.warn(
    `[intelligence] INTELLIGENCE_INTERVAL_DAYS=${raw} is invalid; allowed values are 10 or 30. Using 30.`,
  );
  return 30;
}

function scheduleIntelligenceRuns() {
  const enabled = process.env.INTELLIGENCE_SCHEDULER_ENABLED !== 'false';
  if (!enabled) {
    console.log('[intelligence] Scheduler disabled (INTELLIGENCE_SCHEDULER_ENABLED=false)');
    return;
  }

  const intervalDays = parseIntervalDays();
  const hourUtc = Number(process.env.INTELLIGENCE_HOUR_UTC ?? 3);
  const msPerDay = 24 * 60 * 60 * 1000;
  const daily = parseDailyScheduleFromEnv();
  const dailyEnabled = process.env.DAILY_INTELLIGENCE_ENABLED !== 'false';

  console.log(
    `[intelligence] Monthly scheduler — every ${intervalDays} days at ~${String(hourUtc).padStart(2, '0')}:00 UTC`,
  );
  if (dailyEnabled) {
    console.log(
      `[intelligence] Daily scheduler (IST) — discovery ${daily.discoveryHourIst}:00, verify ${daily.verificationHourIst}:00, theatre ${daily.theatreHourIst}:00, reconcile ${daily.reconciliationHourIst}:00`,
    );
  }

  const tick = async () => {
    const now = new Date();

    // ── Daily IST phases ────────────────────────────────────────────────
    if (dailyEnabled && istMinute(now) <= 5) {
      const hour = istHour(now);
      const date = istDateString(now);
      let phase: DailyPhase | null = null;
      if (hour === daily.discoveryHourIst) phase = 'DAILY_RELEASE_DISCOVERY';
      else if (hour === daily.verificationHourIst) phase = 'DAILY_RELEASE_VERIFICATION';
      else if (hour === daily.theatreHourIst) phase = 'DAILY_THEATRE_VERIFICATION';
      else if (hour === daily.reconciliationHourIst) phase = 'DAILY_RECONCILIATION';

      if (phase) {
        const key = `${date}:${phase}`;
        if (!dailyFired.has(key)) {
          dailyFired.add(key);
          console.log(`[intelligence] Starting ${phase} for ${date}…`);
          try {
            await runDailyIntelligence(prisma, {
              phase,
              targetDate: date,
              triggerType: 'scheduled',
            });
          } catch (e) {
            if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
              console.warn(`[intelligence] ${phase} skipped: ${e.message}`);
            } else {
              console.error(`[intelligence] ${phase} failed`, e);
              dailyFired.delete(key);
            }
          }
        }
      }
    }

    // ── Monthly ─────────────────────────────────────────────────────────
    if (now.getUTCHours() !== hourUtc) return;
    if (now.getUTCMinutes() > 5) return;

    const last = await prisma.agentRun.findFirst({
      where: {
        runType: { in: ['MONTHLY_FILM_INTELLIGENCE_RUN', 'RUN_CURRENT_MONTH'] },
        status: { in: ['RUNNING', 'COMPLETED', 'PARTIAL'] },
      },
      orderBy: { startedAt: 'desc' },
    });

    if (last) {
      const elapsedMs = now.getTime() - last.startedAt.getTime();
      if (elapsedMs < intervalDays * msPerDay) return;
    }

    // Monthly film intelligence remains enabled alongside the News Agent catalogue
    // phase; both share match rules (including PENDING_REVIEW) to avoid double-create.
    const period = currentTargetPeriod();
    console.log(
      `[intelligence] Starting monthly run (${intervalDays}-day interval) for ${period.targetYear}-${period.targetMonth}…`,
    );
    try {
      await runMonthlyIntelligence(prisma, {
        runType: 'MONTHLY_FILM_INTELLIGENCE_RUN',
        triggerType: 'scheduled',
        ...period,
      });
    } catch (e) {
      if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
        console.warn(`[intelligence] Scheduled monthly run skipped: ${e.message}`);
      } else {
        console.error('[intelligence] Scheduled monthly run failed', e);
      }
    }
  };

  setInterval(() => {
    void tick();
  }, 60_000);

  // Social account health — once per day around 04:00 IST
  setInterval(() => {
    if (istHour() !== 4 || istMinute() > 2) return;
    const key = `social-health:${istDateString()}`;
    if (dailyFired.has(key)) return;
    dailyFired.add(key);
    void runSocialAccountHealthCheck(prisma).catch((e) => {
      if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
        console.warn(`[social] Health check skipped: ${e.message}`);
      } else {
        console.error('[social] Health check failed', e);
      }
    });
  }, 60_000);
}

async function runOnStartupIfConfigured() {
  if (process.env.DAILY_RUN_ON_STARTUP === 'true') {
    console.log('[intelligence] DAILY_RUN_ON_STARTUP=true — running daily reconciliation…');
    try {
      const result = await runDailyIntelligence(prisma, {
        phase: 'DAILY_RECONCILIATION',
        triggerType: 'startup',
      });
      console.log(`[intelligence] Daily startup run finished: ${result.status} (${result.runId})`);
    } catch (e) {
      if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
        console.warn(`[intelligence] Daily startup run skipped: ${e.message}`);
      } else {
        console.error('[intelligence] Daily startup run failed', e);
      }
    }
  }

  if (process.env.INTELLIGENCE_RUN_ON_STARTUP === 'true') {
    const period = currentTargetPeriod();
    console.log('[intelligence] INTELLIGENCE_RUN_ON_STARTUP=true — starting monthly run…');
    try {
      const result = await runMonthlyIntelligence(prisma, {
        runType: 'RUN_CURRENT_MONTH',
        triggerType: 'startup',
        ...period,
      });
      console.log(`[intelligence] Monthly startup run finished: ${result.status} (${result.runId})`);
    } catch (e) {
      if (e instanceof AgentDisabledError || e instanceof AgentConfigUnavailableError) {
        console.warn(`[intelligence] Monthly startup run skipped: ${e.message}`);
      } else {
        console.error('[intelligence] Monthly startup run failed', e);
      }
    }
  }
}

async function boot() {
  await prisma.$connect();
  await ensureDefaultAdmin();
  try {
    await ensureAgentConfigurations(prisma);
  } catch (e) {
    console.error('[agents] Failed to ensure agent configurations (API continues)', e);
  }
  scheduleIntelligenceRuns();
  const prune = () =>
    void pruneAnalytics().catch((e) => console.warn('[analytics] prune failed', e));
  prune();
  setInterval(prune, 24 * 60 * 60 * 1000);
  try {
    scheduleNewsAgentRuns(prisma);
  } catch (e) {
    console.error('[NEWS_AGENT] Failed to initialize scheduler (API continues)', e);
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`ಚಿತ್ರಪಟ API listening on http://localhost:${port}`);
    console.log(`API also reachable on your LAN IP (for mobile testing)`);
    void runOnStartupIfConfigured();
  });
}

boot().catch((err) => {
  console.error('Failed to start API', err);
  process.exit(1);
});

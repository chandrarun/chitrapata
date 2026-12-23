import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import {
  AGENT_IDS,
  assertAgentExecutionAllowed,
} from '@chitrapata/intelligence';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Repo root from apps/api/src/lib → ../../../.. */
export function repoRoot(): string {
  return path.resolve(__dirname, '../../../..');
}

export type YoutubeScraperOptions = {
  dryRun?: boolean;
  missingOnly?: boolean;
  refresh?: boolean;
  limit?: number | null;
  year: number;
};

export type YoutubeScraperReport = {
  at?: string;
  source?: string;
  runId?: string;
  dryRun?: boolean;
  missingOnly?: boolean;
  headed?: boolean;
  year?: number | null;
  limit?: number | null;
  stopped?: boolean;
  processed?: number;
  verified?: number;
  rejected?: number;
  written?: number;
  missing?: number;
  blocked?: number;
  failed?: number;
  skippedRejected?: number;
  skippedExisting?: number;
  samplesVerified?: unknown[];
  samplesRejected?: unknown[];
  samplesBlocked?: unknown[];
  errors?: string[];
};

export type YoutubeScraperProgress = {
  runId: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'stopped';
  year: number | null;
  dryRun: boolean;
  headed?: boolean;
  index: number;
  total: number;
  currentMovie: { id: string; titleEn: string; year: number | null } | null;
  phase: string;
  recentOutcomes: {
    movie: string;
    year: number | null;
    outcome: string;
    reason?: string;
    videoId?: string;
  }[];
  counters: Record<string, number>;
  updatedAt?: string;
  report?: YoutubeScraperReport | null;
  error?: string | null;
};

type ActiveRun = {
  runId: string;
  year: number;
  dryRun: boolean;
  child: ChildProcessWithoutNullStreams | null;
  startedAt: string;
  lastProgress: YoutubeScraperProgress | null;
  finished: boolean;
  exitCode: number | null;
  error: string | null;
};

let active: ActiveRun | null = null;

function resolvePython(scraperDir: string): string {
  const winVenv = path.join(scraperDir, '.venv', 'Scripts', 'python.exe');
  const nixVenv = path.join(scraperDir, '.venv', 'bin', 'python');
  if (process.platform === 'win32' && fs.existsSync(winVenv)) return winVenv;
  if (fs.existsSync(nixVenv)) return nixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function paths() {
  const root = repoRoot();
  return {
    root,
    scraperDir: path.join(root, 'scripts', 'python', 'youtube_url_scraper'),
    script: path.join(root, 'scripts', 'python', 'youtube_url_scraper', 'scrape_full_movies.py'),
    progressFile: path.join(root, 'docs', 'youtube-url-scraper-progress.json'),
    stopFile: path.join(root, 'docs', 'youtube-url-scraper.stop'),
    reportFile: path.join(root, 'docs', 'youtube-url-scraper-report.json'),
  };
}

function readJsonFile<T>(file: string): T | null {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function parseProgressLine(line: string): YoutubeScraperProgress | null {
  const idx = line.indexOf('PROGRESS|');
  if (idx < 0) return null;
  try {
    return JSON.parse(line.slice(idx + 'PROGRESS|'.length)) as YoutubeScraperProgress;
  } catch {
    return null;
  }
}

function idleStatus(): YoutubeScraperProgress {
  const p = paths();
  const fromFile = readJsonFile<YoutubeScraperProgress>(p.progressFile);
  if (fromFile && fromFile.status && fromFile.status !== 'running') {
    return {
      ...fromFile,
      report: readJsonFile<YoutubeScraperReport>(p.reportFile),
    };
  }
  return {
    runId: fromFile?.runId ?? '',
    status: 'idle',
    year: fromFile?.year ?? null,
    dryRun: fromFile?.dryRun ?? false,
    index: 0,
    total: 0,
    currentMovie: null,
    phase: 'idle',
    recentOutcomes: fromFile?.recentOutcomes ?? [],
    counters: fromFile?.counters ?? {},
    report: readJsonFile<YoutubeScraperReport>(p.reportFile),
    error: null,
    updatedAt: fromFile?.updatedAt,
  };
}

/**
 * Start scraper in background. Year required. Single-flight.
 * Requires prisma so the authoritative agent enable/disable guard can fail closed.
 */
export async function startYoutubeUrlScraper(
  opts: YoutubeScraperOptions & { prisma: PrismaClient },
): Promise<{
  runId: string;
  status: 'running';
  year: number;
  dryRun: boolean;
  total: number | null;
}> {
  await assertAgentExecutionAllowed(opts.prisma, AGENT_IDS.YOUTUBE_SCRAPER, {
    triggerType: 'manual',
  });

  if (active && !active.finished) {
    const err = new Error('A YouTube scraper run is already active') as Error & { status?: number };
    err.status = 409;
    throw err;
  }

  // Re-check after busy check — disable may race with start.
  await assertAgentExecutionAllowed(opts.prisma, AGENT_IDS.YOUTUBE_SCRAPER, {
    triggerType: 'manual',
    recordSkip: false,
  });

  const p = paths();
  if (!fs.existsSync(p.script)) {
    throw new Error(`YouTube scraper not found at ${p.script}.`);
  }

  const runId = randomUUID();
  const dryRun = Boolean(opts.dryRun);
  const python = resolvePython(p.scraperDir);
  const args = [
    p.script,
    `--year=${opts.year}`,
    `--run-id=${runId}`,
    `--progress-file=${p.progressFile}`,
    `--stop-file=${p.stopFile}`,
  ];
  if (dryRun) args.push('--dry-run');
  if (opts.refresh) args.push('--refresh');
  else if (opts.missingOnly !== false) args.push('--missing-only');
  if (opts.limit != null && opts.limit > 0) args.push(`--limit=${opts.limit}`);

  // Clear previous stop flag
  try {
    if (fs.existsSync(p.stopFile)) fs.unlinkSync(p.stopFile);
  } catch {
    /* ignore */
  }

  const child = spawn(python, args, {
    cwd: p.scraperDir,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    windowsHide: true,
  }) as ChildProcessWithoutNullStreams;

  active = {
    runId,
    year: opts.year,
    dryRun,
    child,
    startedAt: new Date().toISOString(),
    lastProgress: {
      runId,
      status: 'running',
      year: opts.year,
      dryRun,
      index: 0,
      total: 0,
      currentMovie: null,
      phase: 'starting',
      recentOutcomes: [],
      counters: {},
      updatedAt: new Date().toISOString(),
    },
    finished: false,
    exitCode: null,
    error: null,
  };

  let stdoutBuf = '';
  child.stdout.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    stdoutBuf += text;
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() ?? '';
    for (const line of lines) {
      const prog = parseProgressLine(line);
      if (prog && active) active.lastProgress = { ...prog, status: prog.status || 'running' };
    }
  });

  child.stderr.on('data', (chunk: Buffer) => {
    const msg = chunk.toString('utf8').slice(-500);
    if (active) active.error = msg;
  });

  child.on('error', (err) => {
    if (!active) return;
    active.finished = true;
    active.error = err.message;
    active.lastProgress = {
      ...(active.lastProgress ?? idleStatus()),
      status: 'failed',
      error: `Failed to start Python scraper (${python}): ${err.message}. Create .venv, pip install -r requirements.txt, and run playwright install chromium.`,
      phase: 'idle',
      currentMovie: null,
    };
  });

  child.on('close', (code) => {
    if (!active) return;
    active.finished = true;
    active.exitCode = code;
    const fileProg = readJsonFile<YoutubeScraperProgress>(p.progressFile);
    const report = readJsonFile<YoutubeScraperReport>(p.reportFile);
    const stopped = Boolean(report?.stopped) || fileProg?.status === 'stopped';
    const failed = code !== 0 && !stopped;
    active.lastProgress = {
      runId: active.runId,
      status: failed ? 'failed' : stopped ? 'stopped' : 'completed',
      year: active.year,
      dryRun: active.dryRun,
      index: fileProg?.index ?? active.lastProgress?.index ?? 0,
      total: fileProg?.total ?? active.lastProgress?.total ?? 0,
      currentMovie: null,
      phase: 'idle',
      recentOutcomes: fileProg?.recentOutcomes ?? active.lastProgress?.recentOutcomes ?? [],
      counters: fileProg?.counters ?? active.lastProgress?.counters ?? {},
      updatedAt: new Date().toISOString(),
      report,
      error: failed ? active.error || `exit ${code}` : null,
    };
  });

  return {
    runId,
    status: 'running',
    year: opts.year,
    dryRun,
    total: null,
  };
}

export function getYoutubeScraperStatus(): YoutubeScraperProgress {
  if (!active) return idleStatus();
  const p = paths();
  const fileProg = readJsonFile<YoutubeScraperProgress>(p.progressFile);
  const base = active.lastProgress ?? idleStatus();
  const merged: YoutubeScraperProgress = {
    ...base,
    ...(fileProg ?? {}),
    runId: active.runId,
    year: active.year,
    dryRun: active.dryRun,
    status: active.finished
      ? (base.status === 'failed' || base.status === 'stopped' || base.status === 'completed'
          ? base.status
          : 'completed')
      : 'running',
  };
  if (active.finished) {
    merged.report = readJsonFile<YoutubeScraperReport>(p.reportFile);
    merged.currentMovie = merged.status === 'running' ? merged.currentMovie : null;
  }
  return merged;
}

export function requestYoutubeScraperStop(): { runId: string; stopRequested: true } {
  if (!active || active.finished) {
    const err = new Error('No active YouTube scraper run') as Error & { status?: number };
    err.status = 404;
    throw err;
  }
  const p = paths();
  fs.mkdirSync(path.dirname(p.stopFile), { recursive: true });
  fs.writeFileSync(p.stopFile, `stop ${new Date().toISOString()}\n`, 'utf8');
  return { runId: active.runId, stopRequested: true };
}

/** Blocking helper retained for scripts/tests — prefer startYoutubeUrlScraper for Intelligence. */
export async function runYoutubeUrlScraper(
  opts: Omit<YoutubeScraperOptions, 'year'> & { year?: number | null; prisma: PrismaClient },
) {
  if (opts.year == null || opts.year <= 0) {
    return Promise.reject(new Error('year is required'));
  }
  await startYoutubeUrlScraper({ ...opts, year: opts.year, prisma: opts.prisma });
  return new Promise<{
    ok: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    report: YoutubeScraperReport | null;
    python: string;
    script: string;
  }>((resolve) => {
    const tick = () => {
      const st = getYoutubeScraperStatus();
      if (st.status === 'running') {
        setTimeout(tick, 1000);
        return;
      }
      const p = paths();
      resolve({
        ok: st.status === 'completed' || st.status === 'stopped',
        exitCode: active?.exitCode ?? null,
        stdout: '',
        stderr: st.error ?? '',
        report: st.report ?? readJsonFile(p.reportFile),
        python: resolvePython(p.scraperDir),
        script: p.script,
      });
    };
    tick();
  });
}

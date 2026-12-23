/**
 * Spawn Playwright filmmaking scraper (scripts/python/youtube_url_scraper/scrape_filmmaking.py).
 * DISABLED by default and always in production — see filmmakingCollectionPolicy.ts.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FILMMAKING_SCRAPE_DISABLED_CODE,
  filmmakingDiscoveryDisabledMessage,
  isFilmmakingBrowserScrapeEnabled,
} from './filmmakingCollectionPolicy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type FilmmakingScrapeProgress = {
  runId?: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'stopped';
  action?: string;
  phase?: string;
  index?: number;
  total?: number;
  currentLabel?: string | null;
  counters?: {
    queryCount: number;
    discoveredCount: number;
    educationalCount: number;
    duplicateCount: number;
    reviewCount: number;
    approvedCount: number;
    rejectedCount: number;
    blocked?: number;
    failed?: number;
  };
  recentOutcomes?: { title: string; outcome: string; reason?: string }[];
  error?: string | null;
};

function repoRoot(): string {
  // packages/intelligence/src/agent → ../../../../
  return path.resolve(__dirname, '../../../..');
}

function paths() {
  const root = repoRoot();
  const scraperDir = path.join(root, 'scripts', 'python', 'youtube_url_scraper');
  return {
    root,
    scraperDir,
    script: path.join(scraperDir, 'scrape_filmmaking.py'),
    progressFile: path.join(root, 'docs', 'filmmaking-scraper-progress.json'),
    stopFile: path.join(root, 'docs', 'filmmaking-scraper.stop'),
  };
}

function resolvePython(scraperDir: string): string {
  const winVenv = path.join(scraperDir, '.venv', 'Scripts', 'python.exe');
  const nixVenv = path.join(scraperDir, '.venv', 'bin', 'python');
  if (process.platform === 'win32' && fs.existsSync(winVenv)) return winVenv;
  if (fs.existsSync(nixVenv)) return nixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function parseProgressLine(line: string): FilmmakingScrapeProgress | null {
  const idx = line.indexOf('PROGRESS|');
  if (idx < 0) return null;
  try {
    return JSON.parse(line.slice(idx + 'PROGRESS|'.length)) as FilmmakingScrapeProgress;
  } catch {
    return null;
  }
}

export function requestFilmmakingScrapeStop(): void {
  const p = paths();
  try {
    fs.mkdirSync(path.dirname(p.stopFile), { recursive: true });
    fs.writeFileSync(p.stopFile, new Date().toISOString(), 'utf8');
  } catch {
    /* ignore */
  }
}

export type RunFilmmakingBrowserScrapeOpts = {
  limit?: number;
  perQuery?: number;
  trustedOnly?: boolean;
  headed?: boolean;
  dryRun?: boolean;
  onProgress?: (p: FilmmakingScrapeProgress) => void;
  shouldStop?: () => boolean;
};

/**
 * Run browser scrape to completion. Resolves with final counters / status.
 */
export function runFilmmakingBrowserScrape(
  opts: RunFilmmakingBrowserScrapeOpts = {},
): Promise<{
  status: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  counters: NonNullable<FilmmakingScrapeProgress['counters']>;
  errorMessage?: string;
}> {
  if (!isFilmmakingBrowserScrapeEnabled()) {
    return Promise.reject(
      Object.assign(new Error(filmmakingDiscoveryDisabledMessage()), {
        code: FILMMAKING_SCRAPE_DISABLED_CODE,
      }),
    );
  }

  const p = paths();
  if (!fs.existsSync(p.script)) {
    return Promise.reject(
      new Error(`Filmmaking scraper not found at ${p.script}`),
    );
  }

  try {
    if (fs.existsSync(p.stopFile)) fs.unlinkSync(p.stopFile);
  } catch {
    /* ignore */
  }

  const python = resolvePython(p.scraperDir);
  const args = [p.script, '--limit', String(opts.limit ?? 24), '--per-query', String(opts.perQuery ?? 5)];
  if (opts.trustedOnly !== false) args.push('--trusted-only');
  if (opts.trustedOnly === false) args.push('--all-sources');
  if (opts.headed) args.push('--headed');
  if (opts.dryRun) args.push('--dry-run');

  return new Promise((resolve, reject) => {
    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(python, args, {
        cwd: p.scraperDir,
        env: { ...process.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      reject(
        new Error(
          `Failed to start filmmaking scraper (${python}): ${err instanceof Error ? err.message : String(err)}. ` +
            'Create .venv, pip install -r requirements.txt, playwright install chromium.',
        ),
      );
      return;
    }

    let last: FilmmakingScrapeProgress | null = null;
    let stderrBuf = '';
    let settled = false;

    const stopPoll = setInterval(() => {
      if (opts.shouldStop?.()) {
        requestFilmmakingScrapeStop();
      }
    }, 500);

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearInterval(stopPoll);
      fn();
    };

    const onChunk = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const prog = parseProgressLine(line);
        if (prog) {
          last = prog;
          opts.onProgress?.(prog);
        }
      }
    };

    child.stdout.on('data', onChunk);
    child.stderr.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
      onChunk(chunk);
    });

    child.on('error', (err) => {
      finish(() =>
        reject(
          new Error(
            `Filmmaking scraper process error: ${err.message}. Ensure Playwright Chromium is installed.`,
          ),
        ),
      );
    });

    child.on('close', (code) => {
      const counters = last?.counters ?? {
        queryCount: 0,
        discoveredCount: 0,
        educationalCount: 0,
        duplicateCount: 0,
        reviewCount: 0,
        approvedCount: 0,
        rejectedCount: 0,
      };
      if (last?.status === 'stopped' || opts.shouldStop?.()) {
        finish(() => resolve({ status: 'CANCELLED', counters, errorMessage: 'Stopped by admin' }));
        return;
      }
      if (code === 0 || last?.status === 'completed') {
        finish(() => resolve({ status: 'COMPLETED', counters }));
        return;
      }
      const err =
        last?.error ||
        stderrBuf.trim().slice(0, 400) ||
        `Filmmaking scraper exited with code ${code}`;
      finish(() => resolve({ status: 'FAILED', counters, errorMessage: err }));
    });
  });
}

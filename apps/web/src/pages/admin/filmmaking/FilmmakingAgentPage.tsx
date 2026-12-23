import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import {
  useFilmmakingAgentStatus,
  useRunFilmmakingAgent,
  useStopFilmmakingAgent,
  type FilmmakingAgentAction,
} from '../../../api/filmmakingHooks.ts';
import { ApiClientError } from '../../../api/client.ts';
import { container } from '../../../lib/layout.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

const ACTIONS: {
  action: FilmmakingAgentAction;
  label: string;
  description: string;
  disabled?: boolean;
}[] = [
  {
    action: 'discovery',
    label: 'Discovery (disabled)',
    description:
      'Browser scrape and multi-channel API search are disabled. Submit public URLs in Library instead.',
    disabled: true,
  },
  {
    action: 'classification',
    label: 'Classification',
    description: 'Score educational relevance and assign departments/topics.',
  },
  {
    action: 'availability',
    label: 'Availability',
    description: 'Check whether linked videos are still publicly available (videos.list when configured).',
  },
  {
    action: 'revalidate',
    label: 'Revalidate',
    description: 'Re-check metadata and scores for existing library items.',
  },
];

export default function FilmmakingAgentPage() {
  const statusQuery = useFilmmakingAgentStatus({ pollWhenRunning: true });
  const run = useRunFilmmakingAgent();
  const stop = useStopFilmmakingAgent();
  const [message, setMessage] = useState<string | null>(null);
  const [trustedOnly, setTrustedOnly] = useState(true);

  const status = statusQuery.data?.data;
  const running = Boolean(status?.running);

  const start = async (action: FilmmakingAgentAction) => {
    setMessage(null);
    try {
      const res = await run.mutateAsync({
        action,
        trustedSourcesOnly: trustedOnly,
      });
      setMessage(`Started ${action} run ${res.data.runId} (${res.data.status}).`);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setMessage('Another filmmaking agent run is already active (409). Stop it or wait.');
        return;
      }
      setMessage(err instanceof ApiClientError ? err.message : 'Failed to start agent');
    }
  };

  const requestStop = async () => {
    setMessage(null);
    try {
      await stop.mutateAsync();
      setMessage('Stop requested.');
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Failed to stop agent');
    }
  };

  return (
    <>
      <Seo title="Filmmaking Learning Hub Agent" path="/admin/filmmaking/agent" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          ·{' '}
          <Link to="/admin/intelligence" className="hover:text-accent">
            Run Agents
          </Link>{' '}
          ·{' '}
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Agent
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Filmmaking Learning Hub Agent</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Same agent as in Agent Management (<code className="text-xs">filmmaking-agent</code>).
          Automated YouTube HTML scraping is disabled. Curate tutorials via Library URL submit.
          Classification, availability, and revalidate remain available. See
          docs/filmmaking-youtube-compliance-audit.md.
        </p>
        <p className="mt-2 text-sm">
          <Link to="/admin/agents" className="text-accent hover:underline">
            Agent Management →
          </Link>
        </p>

        <FilmmakingAdminNav />

        {statusQuery.isLoading ? (
          <Skeleton className="h-28 w-full max-w-xl rounded-xl" />
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Status</p>
              <p className="mt-2 text-lg font-semibold">
                {running ? (
                  <span className="text-accent">Running</span>
                ) : (
                  <span className="text-muted">Idle</span>
                )}
                {status?.activeRunId ? (
                  <span className="ml-2 text-sm font-normal text-muted">
                    · {status.activeRunId}
                  </span>
                ) : null}
              </p>
              {status?.stopRequested ? (
                <p className="mt-1 text-sm text-amber-400">Stop requested…</p>
              ) : null}
              {status?.phase || status?.currentLabel ? (
                <p className="mt-2 text-sm text-muted">
                  {status.index != null && status.total
                    ? `${status.index} / ${status.total}`
                    : null}
                  {status.phase ? ` · ${status.phase}` : ''}
                  {status.currentLabel ? ` · ${status.currentLabel}` : ''}
                </p>
              ) : null}
              {status?.counters ? (
                <ul className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {(
                    [
                      ['Queries', status.counters.queryCount],
                      ['Discovered', status.counters.discoveredCount],
                      ['Educational', status.counters.educationalCount],
                      ['Duplicates', status.counters.duplicateCount],
                      ['Pending', status.counters.reviewCount],
                    ] as const
                  ).map(([label, value]) => (
                    <li key={label} className="rounded-lg border border-border/60 px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
                      <p className="text-lg font-semibold tabular-nums">{value}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
              {status?.recentOutcomes && status.recentOutcomes.length > 0 ? (
                <ul className="mt-4 max-h-40 space-y-1 overflow-y-auto text-xs text-muted">
                  {[...status.recentOutcomes].reverse().slice(0, 12).map((row, i) => (
                    <li key={`${row.title}-${i}`} className="truncate">
                      <span className="text-text">{row.outcome}</span> · {row.title}
                    </li>
                  ))}
                </ul>
              ) : null}
              {status?.error ? <p className="mt-2 text-sm text-red-400">{status.error}</p> : null}
              {status?.lastRun ? (
                <dl className="mt-4 grid gap-2 border-t border-border/60 pt-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted">Last DB run status</dt>
                    <dd className="text-text">{status.lastRun.status}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Started</dt>
                    <dd className="text-text">
                      {new Date(status.lastRun.startedAt).toLocaleString()}
                    </dd>
                  </div>
                  {status.lastRun.errorMessage ? (
                    <div className="sm:col-span-2">
                      <dt className="text-muted">Error</dt>
                      <dd className="text-red-400">{status.lastRun.errorMessage}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>
            <p className="text-sm text-muted">
              Curate via{' '}
              <Link to="/admin/filmmaking/library" className="text-accent hover:underline">
                Library URL submit
              </Link>
              , then{' '}
              <Link to="/admin/filmmaking/pending" className="text-accent hover:underline">
                review pending tutorials
              </Link>{' '}
              before approving.
            </p>
          </div>
        )}

        <label className="mt-6 flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={trustedOnly}
            onChange={(e) => setTrustedOnly(e.target.checked)}
            className="rounded border-border"
          />
          Trusted sources only (classification / availability)
        </label>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {ACTIONS.map((a) => (
            <li key={a.action} className="rounded-xl border border-border bg-surface p-4">
              <h2 className="font-semibold text-text">{a.label}</h2>
              <p className="mt-1 text-sm text-muted">{a.description}</p>
              <button
                type="button"
                disabled={a.disabled || running || run.isPending}
                onClick={() => void start(a.action)}
                className="btn-gold mt-4 text-sm disabled:opacity-50"
              >
                {a.disabled ? 'Disabled' : `Run ${a.label.toLowerCase()}`}
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!running || stop.isPending}
            onClick={() => void requestStop()}
            className="rounded-lg border border-border px-4 py-2 text-sm text-muted transition enabled:hover:border-red-400 enabled:hover:text-red-400 disabled:opacity-40"
          >
            Stop active run
          </button>
          {message ? <p className="text-sm text-muted">{message}</p> : null}
        </div>
      </div>
    </>
  );
}

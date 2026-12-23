import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { Badge } from '../../components/common/Badge.tsx';
import { container } from '../../lib/layout.ts';
import { ApiClientError } from '../../api/client.ts';
import {
  useAdminAgents,
  useSetAgentEnabled,
  type ManagedAgentStatus,
} from '../../api/adminAgents.ts';
import { AGENT_RUN_PATH, type ManagedAgentId } from '../../lib/managedAgents.ts';

function formatWhen(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function configBadge(enabled: boolean) {
  return enabled ? (
    <Badge variant="accent">Enabled</Badge>
  ) : (
    <Badge variant="muted">Disabled</Badge>
  );
}

function executionBadge(status: string) {
  const s = status.toLowerCase();
  if (s === 'running' || s === 'stopping') return <Badge variant="solid">{status}</Badge>;
  if (s === 'failed') return <Badge variant="breaking">{status}</Badge>;
  if (s === 'succeeded') return <Badge variant="accent">{status}</Badge>;
  if (s === 'skipped' || s === 'queued') return <Badge variant="muted">{status}</Badge>;
  return <Badge variant="default">{status}</Badge>;
}

function AgentRow({
  agent,
  busyId,
  onToggle,
}: {
  agent: ManagedAgentStatus;
  busyId: string | null;
  onToggle: (agent: ManagedAgentStatus, next: boolean) => void;
}) {
  const pending = busyId === agent.agentId;
  return (
    <tr className="border-t border-border/70 align-top">
      <td className="px-3 py-3">
        <p className="font-medium text-text">{agent.name}</p>
        <p className="mt-0.5 text-xs text-muted">{agent.agentId}</p>
        <p className="mt-1 max-w-md text-xs text-muted">{agent.description}</p>
      </td>
      <td className="px-3 py-3 text-xs text-muted">
        <span className="block capitalize">{agent.category.replace(/-/g, ' ')}</span>
        <span className="mt-1 block capitalize text-[11px]">{agent.triggerType}</span>
      </td>
      <td className="px-3 py-3">{configBadge(agent.enabled)}</td>
      <td className="px-3 py-3">
        {executionBadge(agent.executionStatus)}
        {agent.activeRunId ? (
          <p className="mt-1 max-w-[10rem] truncate text-[10px] text-muted" title={agent.activeRunId}>
            {agent.activeRunId}
          </p>
        ) : null}
      </td>
      <td className="px-3 py-3 text-xs text-muted">
        <div>Last: {formatWhen(agent.lastRunAt)}</div>
        <div className="mt-1">Next: {formatWhen(agent.nextRunAt)}</div>
        <div className="mt-1">Result: {agent.lastResult ?? '—'}</div>
        {agent.lastError ? (
          <div className="mt-1 max-w-[14rem] truncate text-red-400" title={agent.lastError}>
            {agent.lastError}
          </div>
        ) : null}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => onToggle(agent, !agent.enabled)}
            className={
              agent.enabled
                ? 'rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition hover:border-red-500/50 hover:text-red-300 disabled:opacity-50'
                : 'rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs text-accent transition hover:bg-accent/20 disabled:opacity-50'
            }
          >
            {pending ? 'Saving…' : agent.enabled ? 'Disable' : 'Enable'}
          </button>
          {AGENT_RUN_PATH[agent.agentId as ManagedAgentId] ? (
            <Link
              to={AGENT_RUN_PATH[agent.agentId as ManagedAgentId]}
              className="text-xs text-accent hover:underline"
            >
              Run agent →
            </Link>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

export default function AgentManagementPage() {
  const [enabledFilter, setEnabledFilter] = useState<'all' | 'true' | 'false'>('all');
  const [category, setCategory] = useState('');
  const [executionStatus, setExecutionStatus] = useState('');
  const [q, setQ] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      enabled: enabledFilter === 'all' ? undefined : enabledFilter === 'true',
      category: category || undefined,
      executionStatus: executionStatus || undefined,
      q: q.trim() || undefined,
    }),
    [enabledFilter, category, executionStatus, q],
  );

  const { data, isLoading, isError, error, refetch } = useAdminAgents(params);
  const setEnabled = useSetAgentEnabled();
  const agents = data ?? [];
  const loadErrorMessage =
    error instanceof ApiClientError
      ? error.message
      : error instanceof Error
        ? error.message
        : 'Request failed';

  const onToggle = async (agent: ManagedAgentStatus, next: boolean) => {
    const action = next ? 'enable' : 'disable';
    const ok = window.confirm(
      next
        ? `Enable agent "${agent.name}"?\n\nFuture scheduled and manual executions will be allowed.`
        : `Disable agent "${agent.name}"?\n\nNew executions will be blocked. In-flight work may continue until it finishes or cooperatively stops.`,
    );
    if (!ok) return;

    setMessage(null);
    setBusyId(agent.agentId);
    try {
      const res = await setEnabled.mutateAsync({ agentId: agent.agentId, enabled: next });
      const stop = res.data.stopSignal;
      const stopNote =
        stop?.signaled && stop.detail ? ` Cooperative stop: ${stop.detail}.` : '';
      setMessage(
        res.data.unchanged
          ? `Already ${action}d.`
          : `Agent "${agent.name}" ${action}d.${stopNote}`,
      );
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : `Failed to ${action} agent`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Seo title="Agent Management" path="/admin/agents" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          · Agents
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Agent Management</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Enable or disable production agents. Disabled agents cannot start new scheduled or manual
          runs. Configuration status is separate from runtime status. To start a run, use{' '}
          <Link to="/admin/intelligence" className="text-accent hover:underline">
            Run Agents
          </Link>
          .
        </p>

        <div className="mt-6 flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            Search
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name or id"
              className="mt-1 block w-48 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
            />
          </label>
          <label className="text-xs text-muted">
            Enabled
            <select
              value={enabledFilter}
              onChange={(e) => setEnabledFilter(e.target.value as 'all' | 'true' | 'false')}
              className="mt-1 block rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
            >
              <option value="all">All</option>
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </label>
          <label className="text-xs text-muted">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 block rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
            >
              <option value="">All</option>
              <option value="cinema-intelligence">Cinema intelligence</option>
              <option value="news">News</option>
              <option value="filmmaking">Filmmaking</option>
              <option value="social">Social</option>
              <option value="scraper">Scraper</option>
            </select>
          </label>
          <label className="text-xs text-muted">
            Execution
            <select
              value={executionStatus}
              onChange={(e) => setExecutionStatus(e.target.value)}
              className="mt-1 block rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
            >
              <option value="">All</option>
              <option value="idle">Idle</option>
              <option value="running">Running</option>
              <option value="stopping">Stopping</option>
              <option value="succeeded">Succeeded</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg border border-border px-3 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-text"
          >
            Refresh
          </button>
        </div>

        {message ? <p className="mt-4 text-sm text-muted">{message}</p> : null}

        <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface/40">
          {isLoading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : isError ? (
            <div className="p-6">
              <EmptyState
                title="Could not load agents"
                description={loadErrorMessage}
                actionLabel="Retry"
                onAction={() => void refetch()}
              />
            </div>
          ) : agents.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No agents registered"
                description="No managed agents match the current filters, or none have been registered yet."
              />
            </div>
          ) : (
            <table className="min-w-full text-left text-sm">
              <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-3 font-medium">Agent</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Config</th>
                  <th className="px-3 py-3 font-medium">Execution</th>
                  <th className="px-3 py-3 font-medium">Activity</th>
                  <th className="px-3 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((agent) => (
                  <AgentRow
                    key={agent.agentId}
                    agent={agent}
                    busyId={busyId}
                    onToggle={(a, next) => void onToggle(a, next)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="mt-4 text-xs text-muted">
          Disabling prevents new starts across schedulers and admin APIs. Already-running filmmaking
          and YouTube scraper jobs receive a cooperative stop signal when supported; other runners
          finish their current execution and then stay idle.
        </p>
      </div>
    </>
  );
}

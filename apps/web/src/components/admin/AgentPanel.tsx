import { Link } from 'react-router-dom';
import { Badge } from '../common/Badge.tsx';
import { agentDomId, agentLabel } from '../../lib/managedAgents.ts';
import type { ManagedAgentStatus } from '../../api/adminAgents.ts';

export function AgentPanelHeader({
  agentId,
  agent,
  eyebrow,
}: {
  agentId: string;
  agent?: ManagedAgentStatus;
  eyebrow?: string;
}) {
  const name = agentLabel(agentId, agent?.name);
  const enabled = agent?.enabled ?? false;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="text-xs uppercase tracking-wider text-muted">{eyebrow}</p>
        ) : null}
        <h3
          id={agentDomId(agentId)}
          className={`font-display text-lg font-semibold ${eyebrow ? 'mt-1' : ''}`}
        >
          {name}
        </h3>
        {agent?.description ? (
          <p className="mt-1 max-w-xl text-sm text-muted">{agent.description}</p>
        ) : null}
        <p className="mt-1 text-[11px] text-muted">{agentId}</p>
      </div>
      {enabled ? (
        <Badge variant="accent">Enabled</Badge>
      ) : (
        <Badge variant="muted">Disabled</Badge>
      )}
    </div>
  );
}

export function AgentDisabledNotice({
  agentId,
  agent,
}: {
  agentId: string;
  agent?: ManagedAgentStatus;
}) {
  const name = agentLabel(agentId, agent?.name);
  return (
    <div
      id={agentDomId(agentId)}
      className="rounded-xl border border-border/60 bg-surface/20 px-4 py-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold">{name}</h3>
          <p className="mt-1 text-sm text-muted">
            This agent is turned off. Turn it on in On / off settings to run it.
          </p>
          <p className="mt-1 text-[11px] text-muted">{agentId}</p>
        </div>
        <Badge variant="muted">Disabled</Badge>
      </div>
      <Link
        to="/admin/agentic?tab=settings"
        className="mt-3 inline-block text-sm text-accent hover:underline"
      >
        Open On / off settings →
      </Link>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from './client.ts';

export type ManagedAgentStatus = {
  agentId: string;
  name: string;
  description: string;
  category: string;
  triggerType: string;
  enabled: boolean;
  configStatus: 'enabled' | 'disabled';
  executionStatus: string;
  lastRunAt: string | null;
  lastCompletedAt: string | null;
  nextRunAt: string | null;
  lastResult: string | null;
  lastError: string | null;
  activeRunId: string | null;
  updatedAt: string | null;
  updatedById: string | null;
};

export type AgentExecutionHistoryItem = {
  id: string;
  agentId: string;
  source: string;
  triggerType: string | null;
  status: string;
  startedAt: string;
  completedAt: string | null;
  skipReason: string | null;
  errorSummary: string | null;
};

export type ListAgentsParams = {
  enabled?: boolean;
  category?: string;
  executionStatus?: string;
  q?: string;
};

function qs(params: ListAgentsParams): string {
  const sp = new URLSearchParams();
  if (params.enabled != null) sp.set('enabled', String(params.enabled));
  if (params.category) sp.set('category', params.category);
  if (params.executionStatus) sp.set('executionStatus', params.executionStatus);
  if (params.q) sp.set('q', params.q);
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function useAdminAgents(params: ListAgentsParams = {}) {
  return useQuery({
    queryKey: ['admin', 'agents', params],
    queryFn: () =>
      apiGet<{ data: ManagedAgentStatus[] }>(`/admin/agents${qs(params)}`).then((r) => r.data),
  });
}

export function useAdminAgent(agentId: string | null) {
  return useQuery({
    queryKey: ['admin', 'agents', agentId],
    enabled: Boolean(agentId),
    queryFn: () =>
      apiGet<{ data: ManagedAgentStatus }>(`/admin/agents/${agentId}`).then((r) => r.data),
  });
}

export function useAdminAgentExecutions(agentId: string | null) {
  return useQuery({
    queryKey: ['admin', 'agents', agentId, 'executions'],
    enabled: Boolean(agentId),
    queryFn: () =>
      apiGet<{ data: AgentExecutionHistoryItem[] }>(
        `/admin/agents/${agentId}/executions?limit=20`,
      ).then((r) => r.data),
  });
}

export function useSetAgentEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { agentId: string; enabled: boolean; note?: string }) =>
      apiPost<{
        data: {
          agentId: string;
          enabled: boolean;
          previousEnabled: boolean;
          unchanged: boolean;
          stopSignal?: { signaled: boolean; detail?: string } | null;
        };
      }>(`/admin/agents/${args.agentId}/${args.enabled ? 'enable' : 'disable'}`, {
        note: args.note ?? null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'agents'] });
    },
  });
}

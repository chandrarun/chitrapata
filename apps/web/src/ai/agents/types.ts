import type { ConfidenceBand } from '../core/confidence.ts';
import type { DemoProposalMeta } from '../core/evidence.ts';

export interface AgentContext {
  jobId: string;
  jobName: string;
  runAt: string;
  inputSummary?: string;
}

export interface AgentResult<TData = unknown> {
  agentName: string;
  jobName: string;
  status: 'success' | 'partial' | 'failed';
  confidence: number;
  confidenceBand: ConfidenceBand;
  meta: DemoProposalMeta;
  data: TData;
  warnings: string[];
  durationMs: number;
}

export interface CinemaAgent {
  readonly name: string;
  run(context: AgentContext, input?: string): Promise<AgentResult>;
}

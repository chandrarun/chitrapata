import { create } from 'zustand';
import type { ConfidenceBand } from '../ai/core/confidence.ts';
import type { AgentResult } from '../ai/agents/types.ts';
import type { JobName } from '../ai/jobs/registry.ts';

export type ReviewDecision = 'pending' | 'approved' | 'rejected';

export interface ReviewRecord {
  id: string;
  proposalId: string;
  jobName: JobName;
  agentName: string;
  confidence: number;
  confidenceBand: ConfidenceBand;
  label: string;
  decision: ReviewDecision;
  reviewedAt?: string;
  reviewerNote?: string;
  result: AgentResult;
}

interface AiReviewState {
  records: ReviewRecord[];
  addFromRun: (jobName: JobName, result: AgentResult) => ReviewRecord;
  approve: (id: string, note?: string) => void;
  reject: (id: string, note?: string) => void;
  reset: (id?: string) => void;
  pending: () => ReviewRecord[];
  byJob: (jobName: JobName) => ReviewRecord[];
}

export const useAiReviewStore = create<AiReviewState>((set, get) => ({
  records: [],

  addFromRun: (jobName, result) => {
    const record: ReviewRecord = {
      id: `review-${result.meta.proposalId}`,
      proposalId: result.meta.proposalId,
      jobName,
      agentName: result.agentName,
      confidence: result.confidence,
      confidenceBand: result.confidenceBand,
      label: result.meta.label,
      decision: 'pending',
      result,
    };

    set((state) => ({
      records: [record, ...state.records.filter((item) => item.proposalId !== record.proposalId)],
    }));

    return record;
  },

  approve: (id, note) => {
    set((state) => ({
      records: state.records.map((record) =>
        record.id === id
          ? {
              ...record,
              decision: 'approved',
              reviewedAt: new Date().toISOString(),
              reviewerNote: note,
            }
          : record,
      ),
    }));
  },

  reject: (id, note) => {
    set((state) => ({
      records: state.records.map((record) =>
        record.id === id
          ? {
              ...record,
              decision: 'rejected',
              reviewedAt: new Date().toISOString(),
              reviewerNote: note,
            }
          : record,
      ),
    }));
  },

  reset: (id) => {
    if (id) {
      set((state) => ({ records: state.records.filter((record) => record.id !== id) }));
      return;
    }
    set({ records: [] });
  },

  pending: () => get().records.filter((record) => record.decision === 'pending'),

  byJob: (jobName) => get().records.filter((record) => record.jobName === jobName),
}));

import type { ZodType } from 'zod';
import { classifyConfidence } from '../core/confidence.ts';
import type { DemoProposalMeta } from '../core/evidence.ts';
import type { AIProvider } from '../providers/types.ts';
import type { AgentContext, AgentResult, CinemaAgent } from './types.ts';

interface ProposalCarrier {
  meta: DemoProposalMeta;
}

export abstract class StructuredAgent<TData extends ProposalCarrier> implements CinemaAgent {
  abstract readonly name: string;
  protected abstract readonly schema: ZodType<TData>;
  protected abstract readonly promptTemplate: string;
  protected readonly provider: AIProvider;

  constructor(provider: AIProvider) {
    this.provider = provider;
  }

  protected buildPrompt(context: AgentContext, input?: string): string {
    const inputBlock = input?.trim()
      ? `\n\n## Input\n${input}`
      : '\n\n## Input\n[DEMO] No live source payload attached in mock run.';
    return `${this.promptTemplate}\n\n## Job\n- id: ${context.jobId}\n- name: ${context.jobName}${inputBlock}`;
  }

  async run(context: AgentContext, input?: string): Promise<AgentResult<TData>> {
    const started = performance.now();
    const prompt = this.buildPrompt(context, input);

    try {
      const data = await this.provider.completeStructured(prompt, this.schema);
      const confidenceBand = classifyConfidence(data.meta.confidence);

      return {
        agentName: this.name,
        jobName: context.jobName,
        status: 'success',
        confidence: data.meta.confidence,
        confidenceBand,
        meta: data.meta,
        data,
        warnings:
          data.meta.isDemo
            ? ['Demo proposal — requires editorial verification before publish.']
            : [],
        durationMs: Math.round(performance.now() - started),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown agent failure';
      throw new AgentExecutionError(this.name, context.jobName, message);
    }
  }
}

export class AgentExecutionError extends Error {
  readonly agentName: string;
  readonly jobName: string;

  constructor(agentName: string, jobName: string, message: string) {
    super(`[${agentName}] job "${jobName}" failed: ${message}`);
    this.name = 'AgentExecutionError';
    this.agentName = agentName;
    this.jobName = jobName;
  }
}

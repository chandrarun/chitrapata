import { sourceHealthSchema, type SourceHealthResult } from '../schemas/conflict.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Source Health Check Prompt

Probe configured intelligence sources and summarize availability.

## Output rules
- Record latency and last-checked timestamp per source.
- Mark degraded when latency exceeds configured thresholds.`;

export class SourceHealthAgent extends StructuredAgent<SourceHealthResult> {
  readonly name = 'SourceHealthAgent';
  protected readonly schema = sourceHealthSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

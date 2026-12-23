import {
  databaseConsistencySchema,
  type DatabaseConsistencyResult,
} from '../schemas/conflict.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Database Consistency Check Prompt

Scan entity references and flag integrity issues for admin review.

## Output rules
- Emit structured issue codes with severity.
- Count entities scanned for audit trail.`;

export class DatabaseConsistencyAgent extends StructuredAgent<DatabaseConsistencyResult> {
  readonly name = 'DatabaseConsistencyAgent';
  protected readonly schema = databaseConsistencySchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

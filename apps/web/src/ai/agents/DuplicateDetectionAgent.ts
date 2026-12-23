import {
  duplicateDetectionSchema,
  type DuplicateDetectionResult,
} from '../schemas/conflict.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Duplicate Detection Prompt

Identify likely duplicate entities in the Chitrapata catalog.

## Output rules
- Score pairs using title, slug, and release metadata overlap.
- Return demo-labeled pairs in mock mode; never merge automatically.`;

export class DuplicateDetectionAgent extends StructuredAgent<DuplicateDetectionResult> {
  readonly name = 'DuplicateDetectionAgent';
  protected readonly schema = duplicateDetectionSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

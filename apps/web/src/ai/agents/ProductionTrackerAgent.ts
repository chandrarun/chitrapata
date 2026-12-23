import {
  productionStatusSchema,
  type ProductionStatusExtraction,
} from '../schemas/productionStatus.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Production Status Prompt

Detect production timeline stage changes for tracked movies.

## Output rules
- Compare against previously known stage when provided.
- Set stageChanged when a transition is supported by evidence.
- Use Chitrapata ProductionStage values only.`;

export class ProductionTrackerAgent extends StructuredAgent<ProductionStatusExtraction> {
  readonly name = 'ProductionTrackerAgent';
  protected readonly schema = productionStatusSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

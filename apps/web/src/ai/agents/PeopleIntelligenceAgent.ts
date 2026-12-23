import { personExtractionSchema, type PersonExtraction } from '../schemas/personExtraction.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Person Extraction Prompt

Extract structured profile data for Kannada film artists and technicians.

## Output rules
- Map profession to the Chitrapata taxonomy.
- Include Kannada name variants when available.
- Attach evidence for bio and filmography claims.`;

export class PeopleIntelligenceAgent extends StructuredAgent<PersonExtraction> {
  readonly name = 'PeopleIntelligenceAgent';
  protected readonly schema = personExtractionSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

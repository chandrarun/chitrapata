import { movieExtractionSchema, type MovieExtraction } from '../schemas/movieExtraction.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Movie Extraction Prompt

Extract structured movie metadata from Kannada cinema source text.

## Output rules
- Return JSON matching the movie extraction schema.
- Include evidence excerpts for every proposed field.
- Never invent release dates, cast, or production credits without source support.
- Preserve Kannada titles when present (kannadaTitle).`;

export class MovieIntelligenceAgent extends StructuredAgent<MovieExtraction> {
  readonly name = 'MovieIntelligenceAgent';
  protected readonly schema = movieExtractionSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

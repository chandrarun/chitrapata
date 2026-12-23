import {
  interviewExtractionSchema,
  type InterviewExtraction,
} from '../schemas/interviewExtraction.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Interview Extraction Prompt

Extract testimonial-ready quotes and metadata from interview transcripts or articles.

## Output rules
- Preserve quote wording exactly in quoteHighlights.
- Link interviewee and related movie when mentioned.
- Include video URL only when explicitly present in source.`;

export class TestimonialAgent extends StructuredAgent<InterviewExtraction> {
  readonly name = 'TestimonialAgent';
  protected readonly schema = interviewExtractionSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

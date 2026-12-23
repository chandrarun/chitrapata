import { releaseDateSchema, type ReleaseDateExtraction } from '../schemas/releaseDate.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Release Date Prompt

Extract release or expected release windows from announcements and trade reports.

## Output rules
- Distinguish confirmed dates from tentative windows.
- Never mark isConfirmed: true without explicit confirmation language in evidence.`;

export class ReleaseCalendarAgent extends StructuredAgent<ReleaseDateExtraction> {
  readonly name = 'ReleaseCalendarAgent';
  protected readonly schema = releaseDateSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

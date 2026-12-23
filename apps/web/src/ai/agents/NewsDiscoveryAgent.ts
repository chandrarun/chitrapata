import { newsClassificationSchema, type NewsClassification } from '../schemas/newsClassification.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# News Classification Prompt

Classify Kannada cinema news for editorial routing on Chitrapata.

## Output rules
- Assign one primary category from the site taxonomy.
- Suggest editorial labels only when strongly supported.
- Flag unrelated or low-signal items with isRelevant: false.`;

export class NewsDiscoveryAgent extends StructuredAgent<NewsClassification> {
  readonly name = 'NewsDiscoveryAgent';
  protected readonly schema = newsClassificationSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

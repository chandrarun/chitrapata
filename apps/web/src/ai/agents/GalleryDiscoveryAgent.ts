import { galleryExtractionSchema, type GalleryExtraction } from '../schemas/galleryExtraction.ts';
import type { AIProvider } from '../providers/types.ts';
import { StructuredAgent } from './baseAgent.ts';

const PROMPT = `# Gallery Extraction Prompt

Propose gallery image records from event coverage and promotional posts.

## Output rules
- Provide alt text and captions suitable for accessibility.
- Tag photography type when inferable from context.
- Associate images with movies and people using extracted names only.`;

export class GalleryDiscoveryAgent extends StructuredAgent<GalleryExtraction> {
  readonly name = 'GalleryDiscoveryAgent';
  protected readonly schema = galleryExtractionSchema;
  protected readonly promptTemplate = PROMPT;

  constructor(provider: AIProvider) {
    super(provider);
  }
}

import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const newsClassificationSchema = z
  .object({
    meta: demoProposalMetaSchema,
    headline: z.string(),
    category: z.enum([
      'cinema',
      'actors',
      'actresses',
      'directors',
      'technicians',
      'shooting',
      'trailer',
      'ott',
      'box-office',
      'events',
    ]),
    editorialLabels: z
      .array(z.enum(['BREAKING', 'EXCLUSIVE', 'TRENDING', 'UPDATE']))
      .default([]),
    relatedMovieTitles: z.array(z.string()).default([]),
    relatedPersonNames: z.array(z.string()).default([]),
    isRelevant: z.boolean(),
  })
  .describe('newsClassification');

export type NewsClassification = z.infer<typeof newsClassificationSchema>;

import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const movieExtractionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    movie: z.object({
      title: z.string(),
      kannadaTitle: z.string().optional(),
      status: z.enum([
        'announced',
        'pre-production',
        'shooting',
        'post-production',
        'ready',
        'released',
      ]),
      genre: z.array(z.string()).default([]),
      productionHouse: z.string().optional(),
      synopsis: z.string().optional(),
    }),
    relatedPersonNames: z.array(z.string()).default([]),
  })
  .describe('movieExtraction');

export type MovieExtraction = z.infer<typeof movieExtractionSchema>;

import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const personExtractionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    person: z.object({
      name: z.string(),
      kannadaName: z.string().optional(),
      profession: z.enum([
        'actor',
        'actress',
        'director',
        'writer',
        'cinematographer',
        'editor',
        'music-director',
        'producer',
        'technician',
        'art-director',
        'stunt-choreographer',
        'costume-designer',
        'makeup-artist',
      ]),
      bio: z.string().optional(),
    }),
    filmographyTitles: z.array(z.string()).default([]),
  })
  .describe('personExtraction');

export type PersonExtraction = z.infer<typeof personExtractionSchema>;

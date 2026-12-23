import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const releaseDateSchema = z
  .object({
    meta: demoProposalMetaSchema,
    movieTitle: z.string(),
    releaseDate: z.string().date().optional(),
    expectedRelease: z.string().optional(),
    isConfirmed: z.boolean(),
    venueHint: z.string().optional(),
  })
  .describe('releaseDate');

export type ReleaseDateExtraction = z.infer<typeof releaseDateSchema>;

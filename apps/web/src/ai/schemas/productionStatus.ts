import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const productionStatusSchema = z
  .object({
    meta: demoProposalMetaSchema,
    movieTitle: z.string(),
    currentStage: z.enum([
      'announcement',
      'pre-production',
      'shooting-started',
      'shooting-completed',
      'post-production',
      'first-look',
      'teaser',
      'trailer',
      'censor',
      'release',
    ]),
    previousStage: z
      .enum([
        'announcement',
        'pre-production',
        'shooting-started',
        'shooting-completed',
        'post-production',
        'first-look',
        'teaser',
        'trailer',
        'censor',
        'release',
      ])
      .optional(),
    stageChanged: z.boolean(),
    notes: z.string().optional(),
  })
  .describe('productionStatus');

export type ProductionStatusExtraction = z.infer<typeof productionStatusSchema>;

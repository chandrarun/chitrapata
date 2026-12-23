import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const entityResolutionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    query: z.string(),
    entityType: z.enum(['movie', 'person', 'news', 'gallery']),
    resolvedId: z.string().nullable(),
    resolvedName: z.string().nullable(),
    matchScore: z.number().min(0).max(1),
    candidateIds: z.array(z.string()).default([]),
  })
  .describe('entityResolution');

export type EntityResolutionResult = z.infer<typeof entityResolutionSchema>;

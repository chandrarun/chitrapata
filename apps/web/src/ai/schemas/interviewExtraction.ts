import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const interviewExtractionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    title: z.string(),
    intervieweeName: z.string(),
    movieTitle: z.string().optional(),
    quoteHighlights: z.array(z.string()).min(1),
    videoUrl: z.string().url().optional(),
    publishedAt: z.string().datetime().optional(),
  })
  .describe('interviewExtraction');

export type InterviewExtraction = z.infer<typeof interviewExtractionSchema>;

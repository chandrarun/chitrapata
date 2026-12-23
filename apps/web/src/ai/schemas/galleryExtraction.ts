import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const galleryExtractionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    images: z
      .array(
        z.object({
          alt: z.string(),
          caption: z.string(),
          imageUrl: z.string().url(),
          movieTitle: z.string().optional(),
          personNames: z.array(z.string()).default([]),
          photographyType: z
            .enum(['on-set', 'bts', 'portrait', 'promotional', 'red-carpet'])
            .optional(),
        }),
      )
      .min(1),
  })
  .describe('galleryExtraction');

export type GalleryExtraction = z.infer<typeof galleryExtractionSchema>;

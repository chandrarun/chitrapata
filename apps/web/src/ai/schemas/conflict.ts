import { z } from 'zod';
import { demoProposalMetaSchema } from '../core/evidence.ts';

export const conflictResolutionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    entityType: z.string(),
    entityId: z.string(),
    field: z.string(),
    existingValue: z.unknown(),
    proposedValue: z.unknown(),
    recommendation: z.enum(['keep-existing', 'accept-proposed', 'merge', 'defer-human']),
    mergeValue: z.unknown().optional(),
    rationale: z.string(),
  })
  .describe('conflictResolution');

export type ConflictResolution = z.infer<typeof conflictResolutionSchema>;

export const duplicateDetectionSchema = z
  .object({
    meta: demoProposalMetaSchema,
    entityType: z.enum(['movie', 'person', 'news']),
    pairs: z.array(
      z.object({
        primaryId: z.string(),
        duplicateId: z.string(),
        score: z.number().min(0).max(1),
        reasons: z.array(z.string()),
      }),
    ),
  })
  .describe('duplicateDetection');

export type DuplicateDetectionResult = z.infer<typeof duplicateDetectionSchema>;

export const sourceHealthSchema = z
  .object({
    meta: demoProposalMetaSchema,
    sources: z.array(
      z.object({
        name: z.string(),
        url: z.string().url(),
        status: z.enum(['healthy', 'degraded', 'offline']),
        latencyMs: z.number().nonnegative(),
        lastCheckedAt: z.string().datetime(),
      }),
    ),
  })
  .describe('sourceHealth');

export type SourceHealthResult = z.infer<typeof sourceHealthSchema>;

export const databaseConsistencySchema = z
  .object({
    meta: demoProposalMetaSchema,
    issues: z.array(
      z.object({
        code: z.string(),
        severity: z.enum(['info', 'warning', 'error']),
        entityType: z.string(),
        entityId: z.string().optional(),
        message: z.string(),
      }),
    ),
    checkedEntities: z.number().int().nonnegative(),
  })
  .describe('databaseConsistency');

export type DatabaseConsistencyResult = z.infer<typeof databaseConsistencySchema>;

import { z } from 'zod';

export const evidenceSchema = z.object({
  sourceUrl: z.string().url(),
  sourceTitle: z.string(),
  excerpt: z.string(),
  fetchedAt: z.string().datetime(),
  language: z.enum(['kn', 'en', 'mixed']).optional(),
});

export type Evidence = z.infer<typeof evidenceSchema>;

export const demoProposalMetaSchema = z.object({
  isDemo: z.literal(true),
  proposalId: z.string(),
  label: z.string(),
  confidence: z.number().min(0).max(100),
  evidence: z.array(evidenceSchema).min(1),
  reasoning: z.string(),
  createdAt: z.string().datetime(),
});

export type DemoProposalMeta = z.infer<typeof demoProposalMetaSchema>;

export function createDemoEvidence(
  partial: Pick<Evidence, 'sourceUrl' | 'sourceTitle' | 'excerpt'> & {
    language?: Evidence['language'];
  },
): Evidence {
  return {
    ...partial,
    fetchedAt: new Date().toISOString(),
    language: partial.language ?? 'mixed',
  };
}

export function createDemoProposalMeta(
  label: string,
  confidence: number,
  evidence: Evidence[],
  reasoning: string,
): DemoProposalMeta {
  return {
    isDemo: true,
    proposalId: `demo-${label.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
    label,
    confidence,
    evidence,
    reasoning,
    createdAt: new Date().toISOString(),
  };
}

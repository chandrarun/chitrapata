import { createHash } from 'node:crypto';
import {
  DEFAULT_CONFIDENCE_THRESHOLDS,
  DEFAULT_SOURCE_WEIGHTS,
  HIGH_IMPACT_FIELDS,
  SAFE_AUTO_APPROVE_FIELDS,
} from '../config/sourceWeights.js';

export type ConfidenceBand = 'auto' | 'propose' | 'review' | 'reject';

export function getSourceWeight(
  sourceType: string,
  weights: Record<string, number> = DEFAULT_SOURCE_WEIGHTS,
): number {
  return weights[sourceType] ?? 0.4;
}

export function scoreConfidence(input: {
  sourceType: string;
  supportingSourceCount?: number;
  conflictPresent?: boolean;
  official?: boolean;
  weights?: Record<string, number>;
}): number {
  if (input.conflictPresent) return Math.min(0.55, getSourceWeight(input.sourceType, input.weights) * 0.5);

  let score = getSourceWeight(input.sourceType, input.weights);
  if (input.official) score = Math.min(1, score + 0.02);
  const support = Math.min(input.supportingSourceCount ?? 0, 3);
  score = Math.min(1, score + support * 0.03);
  return Math.round(score * 1000) / 1000;
}

export function classifyConfidence(
  score: number,
  thresholds = DEFAULT_CONFIDENCE_THRESHOLDS,
): ConfidenceBand {
  if (score >= thresholds.autoApprove) return 'auto';
  if (score >= thresholds.propose) return 'propose';
  if (score >= thresholds.review) return 'review';
  return 'reject';
}

export function canAutoApprove(
  field: string,
  score: number,
  conflictPresent: boolean,
  options?: { fillingEmpty?: boolean },
): boolean {
  if (conflictPresent) return false;
  if (HIGH_IMPACT_FIELDS.has(field)) return false;
  if (!SAFE_AUTO_APPROVE_FIELDS.has(field)) return false;

  // Filling a blank poster/synopsis/ID from a structured source is safe at lower confidence.
  if (options?.fillingEmpty && score >= DEFAULT_CONFIDENCE_THRESHOLDS.review) {
    return true;
  }

  return score >= DEFAULT_CONFIDENCE_THRESHOLDS.autoApprove;
}


export function evidenceHash(parts: {
  url?: string | null;
  field?: string;
  value?: string | null;
  text?: string | null;
}): string {
  const payload = [parts.url ?? '', parts.field ?? '', parts.value ?? '', parts.text ?? ''].join('|');
  return createHash('sha256').update(payload).digest('hex');
}

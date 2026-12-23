export type ConfidenceBand = 'auto' | 'review' | 'human' | 'reject';

export interface ConfidenceThresholds {
  /** Minimum score for automatic acceptance (default 95). */
  auto: number;
  /** Minimum score for editorial review queue (default 80). */
  review: number;
  /** Minimum score for human verification (default 60). */
  human: number;
  /** Scores below human threshold are rejected (default 60). */
  rejectBelow: number;
}

export const DEFAULT_CONFIDENCE_THRESHOLDS: ConfidenceThresholds = {
  auto: 95,
  review: 80,
  human: 60,
  rejectBelow: 60,
};

let activeThresholds: ConfidenceThresholds = { ...DEFAULT_CONFIDENCE_THRESHOLDS };

export function getConfidenceThresholds(): ConfidenceThresholds {
  return { ...activeThresholds };
}

export function setConfidenceThresholds(thresholds: Partial<ConfidenceThresholds>): void {
  activeThresholds = { ...activeThresholds, ...thresholds };
}

export function resetConfidenceThresholds(): void {
  activeThresholds = { ...DEFAULT_CONFIDENCE_THRESHOLDS };
}

export function classifyConfidence(
  score: number,
  thresholds: ConfidenceThresholds = activeThresholds,
): ConfidenceBand {
  if (score >= thresholds.auto) return 'auto';
  if (score >= thresholds.review) return 'review';
  if (score >= thresholds.human) return 'human';
  return 'reject';
}

export function meetsMinimumConfidence(
  score: number,
  minimum: ConfidenceBand,
  thresholds: ConfidenceThresholds = activeThresholds,
): boolean {
  const minimumScores: Record<ConfidenceBand, number> = {
    auto: thresholds.auto,
    review: thresholds.review,
    human: thresholds.human,
    reject: 0,
  };
  return score >= minimumScores[minimum];
}

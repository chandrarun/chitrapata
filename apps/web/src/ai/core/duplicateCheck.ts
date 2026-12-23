export interface DuplicateCandidate {
  id: string;
  title: string;
  slug: string;
  releaseDate?: string;
}

export interface DuplicateMatch {
  primaryId: string;
  duplicateId: string;
  score: number;
  reasons: string[];
}

const normalizeTitle = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

export function findDuplicatePairs(
  items: DuplicateCandidate[],
  minScore = 0.88,
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const left = items[i]!;
      const right = items[j]!;
      const reasons: string[] = [];
      let score = 0;

      const leftTitle = normalizeTitle(left.title);
      const rightTitle = normalizeTitle(right.title);

      if (leftTitle === rightTitle) {
        score += 0.6;
        reasons.push('identical normalized title');
      } else if (leftTitle.includes(rightTitle) || rightTitle.includes(leftTitle)) {
        score += 0.35;
        reasons.push('partial title overlap');
      }

      if (left.slug === right.slug) {
        score += 0.3;
        reasons.push('identical slug');
      }

      if (left.releaseDate && right.releaseDate && left.releaseDate === right.releaseDate) {
        score += 0.1;
        reasons.push('same release date');
      }

      if (score >= minScore) {
        matches.push({
          primaryId: left.id,
          duplicateId: right.id,
          score: Math.min(score, 1),
          reasons,
        });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}

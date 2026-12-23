export interface EntityCandidate {
  id: string;
  name: string;
  aliases: string[];
  kannadaName?: string;
}

export interface EntityMatch {
  candidateId: string;
  matchedAlias: string;
  score: number;
  method: 'exact' | 'alias' | 'fuzzy';
}

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

function levenshtein(a: string, b: string): number {
  const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= a.length; j++) {
    matrix[0]![j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }

  return matrix[b.length]![a.length]!;
}

export function matchEntity(
  query: string,
  candidates: EntityCandidate[],
  minScore = 0.82,
): EntityMatch | null {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return null;

  let best: EntityMatch | null = null;

  for (const candidate of candidates) {
    const labels = [candidate.name, candidate.kannadaName, ...candidate.aliases].filter(
      Boolean,
    ) as string[];

    for (const label of labels) {
      const normalizedLabel = normalize(label);
      if (!normalizedLabel) continue;

      if (normalizedQuery === normalizedLabel) {
        return {
          candidateId: candidate.id,
          matchedAlias: label,
          score: 1,
          method: 'exact',
        };
      }

      const isAlias = candidate.aliases.includes(label);
      if (
        normalizedQuery.includes(normalizedLabel) ||
        normalizedLabel.includes(normalizedQuery)
      ) {
        const score = Math.max(normalizedLabel.length, normalizedQuery.length) /
          (normalizedLabel.length + normalizedQuery.length) *
          1.8;
        const clamped = Math.min(score, 0.95);
        if (!best || clamped > best.score) {
          best = {
            candidateId: candidate.id,
            matchedAlias: label,
            score: clamped,
            method: isAlias ? 'alias' : 'fuzzy',
          };
        }
        continue;
      }

      const distance = levenshtein(normalizedQuery, normalizedLabel);
      const maxLen = Math.max(normalizedQuery.length, normalizedLabel.length);
      const score = maxLen === 0 ? 0 : 1 - distance / maxLen;
      if (score >= minScore && (!best || score > best.score)) {
        best = {
          candidateId: candidate.id,
          matchedAlias: label,
          score,
          method: 'fuzzy',
        };
      }
    }
  }

  return best;
}

export function resolveEntityId(
  query: string,
  candidates: EntityCandidate[],
  minScore = 0.82,
): string | null {
  return matchEntity(query, candidates, minScore)?.candidateId ?? null;
}

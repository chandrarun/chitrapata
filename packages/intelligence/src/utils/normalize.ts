/** Normalize titles/names for entity matching. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasKannadaScript(input: string): boolean {
  return /[\u0C80-\u0CFF]/.test(input);
}

export function slugify(input: string): string {
  const base = normalizeText(input)
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || `item-${Date.now()}`;
}

/** Simple Dice coefficient on character bigrams for fuzzy match. */
export function similarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const bigrams = (s: string): Map<string, number> => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const bg = s.slice(i, i + 2);
      m.set(bg, (m.get(bg) ?? 0) + 1);
    }
    return m;
  };

  const A = bigrams(na);
  const B = bigrams(nb);
  let overlap = 0;
  for (const [k, v] of A) {
    overlap += Math.min(v, B.get(k) ?? 0);
  }
  return (2 * overlap) / (Math.max(na.length - 1, 1) + Math.max(nb.length - 1, 1));
}

export function monthBounds(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { start, end };
}

export function currentTargetPeriod(now = new Date()): { targetYear: number; targetMonth: number } {
  return { targetYear: now.getUTCFullYear(), targetMonth: now.getUTCMonth() + 1 };
}

import type { Paginated } from '../types/index.ts';

export function paginate<T>(
  items: T[],
  page = 1,
  pageSize = 20,
): Paginated<T> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    total: items.length,
  };
}

export function matchesQuery(text: string, query?: string): boolean {
  if (!query?.trim()) {
    return true;
  }
  return text.toLowerCase().includes(query.trim().toLowerCase());
}

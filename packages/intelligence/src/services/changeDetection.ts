export type DetectedChange = {
  field: string;
  oldValue: string | null;
  newValue: string | null;
};

export type FieldConflict = {
  field: string;
  values: { value: string; sourceId?: string; sourceName?: string }[];
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
};

/** Compare previous DB snapshot vs newly discovered values. */
export function detectChanges(
  previous: Record<string, string | null | undefined>,
  discovered: Record<string, string | null | undefined>,
): DetectedChange[] {
  const changes: DetectedChange[] = [];
  for (const [field, newRaw] of Object.entries(discovered)) {
    const newValue = newRaw == null || newRaw === '' ? null : String(newRaw);
    const oldRaw = previous[field];
    const oldValue = oldRaw == null || oldRaw === '' ? null : String(oldRaw);
    if (oldValue === newValue) continue;
    if (oldValue == null && newValue == null) continue;
    changes.push({ field, oldValue, newValue });
  }
  return changes;
}

/** Detect conflicting values across sources for the same field. */
export function detectConflicts(
  claims: { field: string; value: string; sourceId?: string; sourceName?: string }[],
): FieldConflict[] {
  const byField = new Map<string, { value: string; sourceId?: string; sourceName?: string }[]>();
  for (const c of claims) {
    const list = byField.get(c.field) ?? [];
    list.push({ value: c.value, sourceId: c.sourceId, sourceName: c.sourceName });
    byField.set(c.field, list);
  }

  const conflicts: FieldConflict[] = [];
  for (const [field, list] of byField) {
    const unique = new Map<string, typeof list>();
    for (const item of list) {
      const key = item.value.trim().toLowerCase();
      const arr = unique.get(key) ?? [];
      arr.push(item);
      unique.set(key, arr);
    }
    if (unique.size <= 1) continue;
    const values = [...unique.values()].map((v) => v[0]);
    const severity =
      field === 'releaseDate' || field === 'status' || field === 'productionStatus'
        ? 'HIGH'
        : field === 'director' || field === 'cast'
          ? 'MEDIUM'
          : 'LOW';
    conflicts.push({ field, values, severity });
  }
  return conflicts;
}

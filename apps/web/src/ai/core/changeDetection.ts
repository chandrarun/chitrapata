export interface TrackedField<T = unknown> {
  key: string;
  previous: T | null;
  proposed: T;
  changed: boolean;
}

export interface ChangeSet {
  entityId: string;
  entityType: string;
  fields: TrackedField[];
  hasChanges: boolean;
  detectedAt: string;
}

export function detectChanges<T extends Record<string, unknown>>(
  entityId: string,
  entityType: string,
  previous: Partial<T> | null,
  proposed: Partial<T>,
  keys: (keyof T)[],
): ChangeSet {
  const fields: TrackedField[] = keys.map((key) => {
    const prevValue = previous?.[key] ?? null;
    const nextValue = proposed[key];
    const changed = JSON.stringify(prevValue) !== JSON.stringify(nextValue);

    return {
      key: String(key),
      previous: prevValue,
      proposed: nextValue,
      changed,
    };
  });

  return {
    entityId,
    entityType,
    fields,
    hasChanges: fields.some((field) => field.changed),
    detectedAt: new Date().toISOString(),
  };
}

export function summarizeChanges(changeSet: ChangeSet): string[] {
  return changeSet.fields
    .filter((field) => field.changed)
    .map((field) => `${field.key}: ${JSON.stringify(field.previous)} → ${JSON.stringify(field.proposed)}`);
}

import { useCallback, useSyncExternalStore } from 'react';

export type FavoriteKind = 'movie' | 'person' | 'news' | 'gallery';

const STORAGE_KEY = 'chitrapata:favorites';

const listeners = new Set<() => void>();
let snapshot: readonly string[] = read();

function read(): readonly string[] {
  if (typeof localStorage === 'undefined') {
    return [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function write(next: readonly string[]): void {
  snapshot = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage may be unavailable (private mode / quota) — keep the in-memory value.
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      snapshot = read();
      emit();
    }
  };

  if (listeners.size === 1) {
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }

  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly string[] {
  return snapshot;
}

function getServerSnapshot(): readonly string[] {
  return [];
}

export function favoriteKey(kind: FavoriteKind, id: string): string {
  return `${kind}:${id}`;
}

export interface UseFavoritesResult {
  favorites: readonly string[];
  isFavorite: (kind: FavoriteKind, id: string) => boolean;
  toggleFavorite: (kind: FavoriteKind, id: string) => void;
  idsOfKind: (kind: FavoriteKind) => string[];
  clearFavorites: () => void;
  count: number;
}

export function useFavorites(): UseFavoritesResult {
  const favorites = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const isFavorite = useCallback(
    (kind: FavoriteKind, id: string) => favorites.includes(favoriteKey(kind, id)),
    [favorites],
  );

  const toggleFavorite = useCallback(
    (kind: FavoriteKind, id: string) => {
      const key = favoriteKey(kind, id);
      const current = getSnapshot();
      write(
        current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key],
      );
    },
    [],
  );

  const idsOfKind = useCallback(
    (kind: FavoriteKind) =>
      favorites
        .filter((entry) => entry.startsWith(`${kind}:`))
        .map((entry) => entry.slice(kind.length + 1)),
    [favorites],
  );

  const clearFavorites = useCallback(() => {
    write([]);
  }, []);

  return {
    favorites,
    isFavorite,
    toggleFavorite,
    idsOfKind,
    clearFavorites,
    count: favorites.length,
  };
}

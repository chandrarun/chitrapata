import { create } from 'zustand';
import i18next from 'i18next';

export const LANGUAGES = ['kn', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_STORAGE_KEY = 'chitrapata-language';

export const FALLBACK_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

export function detectLanguage(): Language {
  return 'en';
}

function applyLanguage(language: Language): void {
  if (i18next.isInitialized && i18next.language !== language) {
    void i18next.changeLanguage(language);
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language;
  }
}

interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
}

/** Phase 1: English only — setLanguage / toggle are no-ops that keep `en`. */
export const useLanguageStore = create<LanguageState>(() => ({
  language: 'en',
  setLanguage: () => {
    applyLanguage('en');
  },
  toggleLanguage: () => {
    applyLanguage('en');
  },
}));

export function getLanguage(): Language {
  return 'en';
}

export function useLanguage(): Language {
  return useLanguageStore((state) => state.language);
}

export function useSetLanguage(): (language: Language) => void {
  return useLanguageStore.getState().setLanguage;
}

if (typeof window !== 'undefined') {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  } catch {
    /* ignore */
  }
  applyLanguage('en');
}

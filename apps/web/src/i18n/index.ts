import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

/** Phase 1 UI is English-only; `kn` remains in the type for data fields. */
export type AppLanguage = 'kn' | 'en';

const STORAGE_KEY = 'chitrapata-language';

export function detectLanguage(): AppLanguage {
  return 'en';
}

export function persistLanguage(_lang: AppLanguage) {
  localStorage.setItem(STORAGE_KEY, 'en');
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

if (typeof window !== 'undefined') {
  localStorage.setItem(STORAGE_KEY, 'en');
  document.documentElement.lang = 'en';
}

export default i18n;

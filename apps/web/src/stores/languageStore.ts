import { create } from 'zustand';
import i18n, { type AppLanguage } from '../i18n/index.ts';

type LanguageState = {
  /** Phase 1: always English */
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
};

export const useLanguageStore = create<LanguageState>(() => ({
  language: 'en',
  setLanguage: () => {
    void i18n.changeLanguage('en');
  },
}));

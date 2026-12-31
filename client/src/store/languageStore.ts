import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE, type Language } from '../i18n/languages';
import { translations } from '../i18n/translations';

interface LanguageStore {
  language: string;
  setLanguage: (lang: string) => void;
  getLanguage: () => Language;
  t: (key: string, fallback?: string) => string;
}

export const useLanguageStore = create<LanguageStore>()(
  persist(
    (set, get) => ({
      language: 'en',

      setLanguage: (lang: string) => {
        const targetLang = SUPPORTED_LANGUAGES.find(l => l.code === lang) || DEFAULT_LANGUAGE;
        
        // Update document direction for RTL languages like Arabic & Urdu
        if (typeof document !== 'undefined') {
          document.documentElement.dir = targetLang.direction || 'ltr';
          document.documentElement.lang = targetLang.code;
        }

        set({ language: targetLang.code });
      },

      getLanguage: () => {
        const state = get();
        return SUPPORTED_LANGUAGES.find(l => l.code === state.language) || DEFAULT_LANGUAGE;
      },

      t: (key: string, fallback?: string) => {
        const currentLang = get().language;
        
        // 1. Try currently selected language dictionary
        const langDict = translations[currentLang];
        if (langDict && langDict[key]) {
          return langDict[key];
        }

        // 2. Fallback to English dictionary
        const enDict = translations['en'];
        if (enDict && enDict[key]) {
          return enDict[key];
        }

        // 3. Fallback to provided human-readable fallback string, or key if nothing else
        return fallback || key;
      }
    }),
    {
      name: 'novacare-language-preference'
    }
  )
);

/** English is the fallback. A new one needs an entry here and a `locales` folder with every namespace */
export const LANGUAGES = {
  en: "English",
  de: "Deutsch",
} as const;

export type Language = keyof typeof LANGUAGES;

export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];

export const FALLBACK_LANGUAGE: Language = "en";

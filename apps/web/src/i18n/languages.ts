/**
 * The languages the app is translated into; English is the fallback. Adding
 * one means an entry here and a folder in `locales` with every namespace.
 */
export const LANGUAGES = {
  en: "English",
  de: "Deutsch",
} as const;

export type Language = keyof typeof LANGUAGES;

export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];

export const FALLBACK_LANGUAGE: Language = "en";

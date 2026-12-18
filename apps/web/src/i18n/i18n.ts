import type { Language } from "./languages";
import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { z } from "zod";
import { FALLBACK_LANGUAGE, LANGUAGE_IDS } from "./languages";
import { de } from "./locales/de";
import { en } from "./locales/en";

/** Where the chosen language is kept on the device. */
export const LANGUAGE_STORAGE_KEY = "language";

const ZOD_LOCALES: Record<Language, () => Parameters<typeof z.config>[0]> = {
  en: z.locales.en,
  de: z.locales.de,
};

/** Keeps the page language and zod's messages in step with the app. */
function applyLanguage(language: string) {
  const id = toLanguage(language);
  if (typeof document !== "undefined") document.documentElement.lang = id;
  z.config(ZOD_LOCALES[id]());
}

/** The supported language a tag like "de-AT" stands for; English for anything else. */
export function toLanguage(tag: string | undefined): Language {
  const base = tag?.split("-")[0];
  return LANGUAGE_IDS.find((id) => id === base) ?? FALLBACK_LANGUAGE;
}

i18next.on("languageChanged", applyLanguage);

// Starts in the browser's language until one is chosen in the settings
void i18next
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en, de },
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: LANGUAGE_IDS,
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    defaultNS: "common",
    ns: Object.keys(en),
    interpolation: { escapeValue: false },
    returnNull: false,
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ["localStorage"],
    },
  });

export { i18next as i18n };

/** The current app language. */
export function currentLanguage(): Language {
  return toLanguage(i18next.resolvedLanguage ?? i18next.language);
}

/** Locale for Intl formatting; English uses British dates ("14 Dec"). */
const INTL_LOCALES: Record<Language, string> = {
  en: "en-GB",
  de: "de-DE",
};

/** The locale numbers and dates are formatted with in the current language. */
export function intlLocale(): string {
  return INTL_LOCALES[currentLanguage()];
}

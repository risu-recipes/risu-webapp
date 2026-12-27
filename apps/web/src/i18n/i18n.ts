import type { BackendModule } from "i18next";
import type { Language } from "./languages";
import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { z } from "zod";
import { readText, writeText } from "../utils/deviceStorage";
import { FALLBACK_LANGUAGE, LANGUAGE_IDS } from "./languages";
import { en } from "./locales/en";

export const LANGUAGE_STORAGE_KEY = "risu.language";

const ZOD_LOCALES: Record<Language, () => Parameters<typeof z.config>[0]> = {
  en: z.locales.en,
  de: z.locales.de,
};

function applyLanguage(language: string) {
  const id = toLanguage(language);
  if (typeof document !== "undefined") document.documentElement.lang = id;
  z.config(ZOD_LOCALES[id]());
}

/** English for anything unsupported */
export function toLanguage(tag: string | undefined): Language {
  const base = tag?.split("-")[0];
  return LANGUAGE_IDS.find((id) => id === base) ?? FALLBACK_LANGUAGE;
}

i18next.on("languageChanged", applyLanguage);

type Locale = typeof en;

/** Lazy loaded; English is bundled as fallback */
const LOCALE_LOADERS: Record<
  Exclude<Language, typeof FALLBACK_LANGUAGE>,
  () => Promise<Locale>
> = {
  de: () => import("./locales/de").then((module) => module.de),
};

const lazyLocales: BackendModule = {
  type: "backend",
  init: () => {},
  read: (language, namespace, callback) => {
    const load = LOCALE_LOADERS[
      toLanguage(language) as keyof typeof LOCALE_LOADERS
    ] as (() => Promise<Locale>) | undefined;
    if (!load) {
      callback(null, en[namespace as keyof Locale]);
      return;
    }
    load().then(
      (locale) => callback(null, locale[namespace as keyof Locale]),
      (error: Error) => callback(error, false)
    );
  },
};

// Device choice, else browser; `useAppliedPreferences` may switch later
export const i18nReady = i18next
  .use(lazyLocales)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en },
    // English comes with the bundle, the backend loads the others
    partialBundledLanguages: true,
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
      // Only `chooseLanguage` stores, so a browser guess is told from a real choice
      caches: [],
    },
  });

export { i18next as i18n };

/** The device choice wins over the instance default */
export function chooseLanguage(language: string): Promise<unknown> {
  writeText(LANGUAGE_STORAGE_KEY, language);
  return i18next.changeLanguage(language);
}

export function hasChosenLanguage(): boolean {
  return readText(LANGUAGE_STORAGE_KEY) !== null;
}

/** Null if not translated */
export function supportedLanguage(
  id: string | null | undefined
): Language | null {
  return LANGUAGE_IDS.find((language) => language === id) ?? null;
}

export function currentLanguage(): Language {
  return toLanguage(i18next.resolvedLanguage ?? i18next.language);
}

/** English uses British dates ("14 Dec") */
const INTL_LOCALES: Record<Language, string> = {
  en: "en-GB",
  de: "de-DE",
};

export function intlLocale(): string {
  return INTL_LOCALES[currentLanguage()];
}

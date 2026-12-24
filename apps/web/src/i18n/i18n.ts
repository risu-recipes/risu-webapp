import type { BackendModule } from "i18next";
import type { Language } from "./languages";
import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { z } from "zod";
import { readText, writeText } from "../utils/deviceStorage";
import { FALLBACK_LANGUAGE, LANGUAGE_IDS } from "./languages";
import { en } from "./locales/en";

/** Where the chosen language is kept on the device. */
export const LANGUAGE_STORAGE_KEY = "risu.language";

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

type Locale = typeof en;

/** The other languages' texts, loaded the first time one is used; English is in the bundle as the fallback */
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

// Starts in a language chosen on this device, else the browser's; `useAppliedPreferences` may then switch to
// the account's language or the instance default. Resolves once that language's texts are there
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
      // Only a real choice is kept (`chooseLanguage`), so a guess from the browser can be told from it
      caches: [],
    },
  });

export { i18next as i18n };

/** Switches the app language and keeps it on this device, where it wins over the instance default */
export function chooseLanguage(language: string): Promise<unknown> {
  writeText(LANGUAGE_STORAGE_KEY, language);
  return i18next.changeLanguage(language);
}

/** Whether someone picked the app language on this device */
export function hasChosenLanguage(): boolean {
  return readText(LANGUAGE_STORAGE_KEY) !== null;
}

/** The supported language of an id, or null for one the app is not translated into */
export function supportedLanguage(
  id: string | null | undefined
): Language | null {
  return LANGUAGE_IDS.find((language) => language === id) ?? null;
}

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

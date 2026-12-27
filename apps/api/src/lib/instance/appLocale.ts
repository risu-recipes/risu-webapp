import type { AppLocale } from "@risu/shared/user";
import { locales } from "@risu/shared/user";

/** User's language, else instance default, else English */
export function appLocaleOf(userLocale: string | null | undefined, defaultLanguage: string): AppLocale {
  for (const candidate of [userLocale, defaultLanguage]) {
    const language = candidate?.trim().slice(0, 2).toLowerCase();
    const match = locales.find((locale) => locale === language);
    if (match) {
      return match;
    }
  }
  return "en";
}

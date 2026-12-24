import type { AppLocale } from "@risu/shared/user";
import { locales } from "@risu/shared/user";

/** The language the server writes to someone in (mails, the calendar feed, the first categories and labels): their own, else the instance default, else English */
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

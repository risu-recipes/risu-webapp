import { intlLocale } from "../i18n/i18n";

let collator: { locale: string; compare: Intl.Collator["compare"] } | undefined;

/** For sorting by name in the app language, which may be another one than the browser's ("Ö" after "O" in German, after "Z" in Swedish) */
export function compareNames(a: string, b: string): number {
  const locale = intlLocale();
  if (collator?.locale !== locale) collator = { locale, compare: new Intl.Collator(locale).compare };
  return collator.compare(a, b);
}

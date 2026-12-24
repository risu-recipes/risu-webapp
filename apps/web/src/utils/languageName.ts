import { currentLanguage } from "../i18n/i18n";

/** What a language is called in the app language ("German", "Deutsch"), starting with a capital as in a list */
export function languageName(code: string): string {
  const locale = currentLanguage();
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

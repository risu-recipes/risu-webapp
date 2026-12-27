import { currentLanguage } from "@/i18n/i18n";

/** Capitalized as in a list ("German", "Deutsch") */
export function languageName(code: string): string {
  const locale = currentLanguage();
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

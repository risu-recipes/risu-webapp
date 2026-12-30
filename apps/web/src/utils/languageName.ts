import { currentLanguage } from "@/i18n/i18n";
import { capitalized } from "@/utils/capitalized";

/** Capitalized as in a list ("German", "Deutsch"); the code itself when nobody knows it */
export function languageName(code: string): string {
  try {
    return capitalized(new Intl.DisplayNames([currentLanguage()], { type: "language" }).of(code) ?? code);
  } catch {
    // Recipes from elsewhere may have codes like "en-12", for which `of` throws
    return code;
  }
}

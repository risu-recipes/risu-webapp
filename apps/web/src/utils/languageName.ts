import { currentLanguage } from "@/i18n/i18n";
import { capitalized } from "@/utils/capitalized";

/** Capitalized as in a list ("German", "Deutsch") */
export const languageName = (code: string): string => capitalized(new Intl.DisplayNames([currentLanguage()], { type: "language" }).of(code) ?? code);

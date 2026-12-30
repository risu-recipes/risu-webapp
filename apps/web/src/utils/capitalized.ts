import { currentLanguage } from "../i18n/i18n";

export const capitalized = (text: string): string => text.charAt(0).toLocaleUpperCase(currentLanguage()) + text.slice(1);

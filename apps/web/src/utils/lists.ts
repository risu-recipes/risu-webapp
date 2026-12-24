import { intlLocale } from "../i18n/i18n";

/** "eggs, spinach, feta": names in a row, as a recipe row lists what it uses. Not `Intl.ListFormat`, which puts an "und" before the third in German */
export const commaList = (names: readonly string[]): string => names.join(", ");

/** "salt, pepper and oil" */
export const andList = (names: readonly string[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(names);

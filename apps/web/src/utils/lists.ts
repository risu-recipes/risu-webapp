import { intlLocale } from "../i18n/i18n";

/** Not `Intl.ListFormat`, which puts an "und" before the third in German */
export const commaList = (names: readonly string[]): string => names.join(", ");

export const andList = (names: readonly string[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(names);

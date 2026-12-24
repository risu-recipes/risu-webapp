import { roundTo } from "@risu/shared/units";
import { intlLocale } from "../i18n/i18n";

/** A number rounded to two decimals (or `decimals`) in the app language, e.g. "0.5" or "0,5". */
export function formatNumber(number: number, decimals = 2): string {
  return new Intl.NumberFormat(intlLocale(), {
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(roundTo(number, decimals));
}

/** A whole number with digit grouping in the app language: "2,390" or "2.390" */
export function formatWhole(number: number): string {
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 0 }).format(number);
}

/** An activity factor with all its digits: "1.375" or "1,375" */
export function formatFactor(factor: number): string {
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 3 }).format(factor);
}

/** A share given in whole percent, as the app language writes it: "22%" or "22 %" */
export function formatPercent(percent: number): string {
  const format = new Intl.NumberFormat(intlLocale(), { style: "percent", maximumFractionDigits: 0 });
  // A share above 0 that would round to "0%" reads as less than one percent
  if (percent > 0 && percent < 0.5) return `<${format.format(0.01)}`;
  return format.format(percent / 100);
}

/**
 * Format of number inputs. Without digit grouping, a German "1.5" is refused
 * as typed instead of being read as 15 ("." groups thousands there).
 */
export const NUMBER_FIELD_FORMAT: Intl.NumberFormatOptions = { useGrouping: false };

/** The decimal separator of a locale, e.g. "," for "de-DE". */
export function decimalSeparator(locale: string): string {
  return new Intl.NumberFormat(locale)
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")
    ?.value ?? ".";
}

/**
 * Typed or pasted text with the other common separator ("." or ",") turned
 * into the locale's decimal separator, so "1.5" and "1,5" both mean 1.5 in
 * any language. Undefined when nothing needs changing, and for text that
 * already has the locale's separator too (like "1.500,5"), which stays as is.
 */
export function withDecimalSeparator(
  text: string | null,
  decimal: string
): string | undefined {
  const other = decimal === "," ? "." : ",";
  if (!text?.includes(other) || text.includes(decimal)) return undefined;
  return text.replaceAll(other, decimal);
}

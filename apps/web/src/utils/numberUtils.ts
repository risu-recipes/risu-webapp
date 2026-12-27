import { roundTo } from "@risu/shared/units";
import { intlLocale } from "../i18n/i18n";

export function formatNumber(number: number, decimals = 2): string {
  return new Intl.NumberFormat(intlLocale(), {
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(roundTo(number, decimals));
}

export function formatWhole(number: number): string {
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 0 }).format(number);
}

export function formatFactor(factor: number): string {
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 3 }).format(factor);
}

export function formatPercent(percent: number): string {
  const format = new Intl.NumberFormat(intlLocale(), { style: "percent", maximumFractionDigits: 0 });
  // A share above 0 that would round to "0%" reads as less than one percent
  if (percent > 0 && percent < 0.5) return `<${format.format(0.01)}`;
  return format.format(percent / 100);
}

/** Without grouping, a German "1.5" is refused instead of read as 15 */
export const NUMBER_FIELD_FORMAT: Intl.NumberFormatOptions = { useGrouping: false };

export function decimalSeparator(locale: string): string {
  return new Intl.NumberFormat(locale)
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")
    ?.value ?? ".";
}

/** Swaps "." or "," to the locale's. Undefined if no change, also when it has both (like "1.500,5") */
export function withDecimalSeparator(
  text: string | null,
  decimal: string
): string | undefined {
  const other = decimal === "," ? "." : ",";
  if (!text?.includes(other) || text.includes(decimal)) return undefined;
  return text.replaceAll(other, decimal);
}

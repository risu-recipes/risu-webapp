import { intlLocale } from "../i18n/i18n";

const UNITS = ["B", "KB", "MB", "GB", "TB"];

/** A size for people: "340 MB", "1.2 GB" (decimal comma in German), which stays on one line */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  const text = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value);
  return `${text}\u00A0${UNITS[unit]}`;
}

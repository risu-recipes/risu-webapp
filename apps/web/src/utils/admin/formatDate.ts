import { intlLocale } from "../../i18n/i18n";

/** A date for people ("12 Jan 2027"), from an ISO time */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(intlLocale(), { day: "numeric", month: "short", year: "numeric" });
}

/** A date with the time ("12 Jan 2027, 21:40"), from an ISO time */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(intlLocale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** The month and year ("Mar 2026"), from an ISO time */
export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString(intlLocale(), { month: "short", year: "numeric" });
}

import { intlLocale } from "@/i18n/i18n";

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(intlLocale(), { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(intlLocale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString(intlLocale(), { month: "short", year: "numeric" });
}

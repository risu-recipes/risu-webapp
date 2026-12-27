import type { Label } from "@risu/shared/label";
import { intlLocale } from "@/i18n/i18n";

/** Sorted in the app language: umlauts with their letter, not after "Z" as on the server */
export function sortLabels<T extends Pick<Label, "id" | "text">>(labels: readonly T[], locale = intlLocale()): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true });
  return [...labels].sort((a, b) => collator.compare(a.text, b.text) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

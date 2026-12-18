import type { LogLevel } from "@risu/shared/log";
import { intlLocale } from "../../i18n/i18n";

/** The chip colour of a level: the more severe, the louder */
export const LOG_LEVEL_COLOR = { debug: "default", info: "accent", warn: "warning", error: "danger" } as const satisfies Record<LogLevel, string>;

/** A detail as text: strings as they are (a stack keeps its lines), anything else as indented JSON */
export function logFieldText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

/** The time of an entry with seconds; the date only when it is not from today */
export function formatLogTime(iso: string, now = new Date()): string {
  const time = new Date(iso);
  const sameDay = time.toDateString() === now.toDateString();
  return time.toLocaleString(intlLocale(), {
    ...(sameDay ? {} : { day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

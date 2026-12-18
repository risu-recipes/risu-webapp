import type { LogArea, LogLevel } from "@risu/shared/log";

export const logFormats = ["text", "json"] as const;
export type LogFormat = (typeof logFormats)[number];

/** One entry after redaction: what is printed, stored and downloaded */
export interface LogRecord {
  time: Date;
  level: LogLevel;
  area: LogArea;
  message: string;
  fields: Record<string, unknown>;
}

const plainValue = /^[\w.:/@+-]+$/;

function textValue(value: unknown): string {
  if (typeof value === "string") {
    return plainValue.test(value) ? value : JSON.stringify(value);
  }
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return String(value);
  }
  return JSON.stringify(value);
}

/** `2026-12-18T09:30:00.000Z INFO  auth Signed in userId=… username=ann`: one line, easy to read in a terminal */
export function formatText(record: LogRecord): string {
  const details = Object.entries(record.fields).map(([name, value]) => `${name}=${textValue(value)}`);
  // A message never breaks the one line per entry rule
  const message = record.message.replaceAll(/\r?\n/g, " ");
  return [record.time.toISOString(), record.level.toUpperCase().padEnd(5), record.area, message, ...details].join(" ");
}

/** One JSON object per line (NDJSON), for log collectors */
export function formatJson(record: LogRecord): string {
  return JSON.stringify({ time: record.time.toISOString(), level: record.level, area: record.area, message: record.message, ...(Object.keys(record.fields).length > 0 ? { fields: record.fields } : {}) });
}

export function formatRecord(record: LogRecord, format: LogFormat): string {
  return format === "json" ? formatJson(record) : formatText(record);
}

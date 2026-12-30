import { z } from "zod";
import { pageFields } from "./schemaParts";

/** Least severe first; a level includes all after it */
export const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof logLevels)[number];

export const logAreas = ["startup", "http", "auth", "admin", "backups", "webhooks", "meal_plan", "email", "mcp", "live", "config", "imports", "communities", "sources", "ai"] as const;
export type LogArea = (typeof logAreas)[number];

export function isLogLevelAtLeast(level: LogLevel, minimum: LogLevel): boolean {
  return logLevels.indexOf(level) >= logLevels.indexOf(minimum);
}

export function logLevelsFrom(minimum: LogLevel): LogLevel[] {
  return logLevels.slice(logLevels.indexOf(minimum));
}

export interface LogEntry {
  id: number;
  /** ISO */
  time: string;
  level: LogLevel;
  area: LogArea;
  message: string;
  /** Secrets are "[redacted]" before writing */
  fields: Record<string, unknown>;
}

export const maxLogPageSize = 200;
export const maxLogSearchLength = 200;

export const logFilterSchema = z.object({
  level: z.enum(logLevels).optional(),
  /** This level and above */
  minLevel: z.enum(logLevels).optional(),
  area: z.enum(logAreas).optional(),
  /** ISO; `from` inclusive, `to` exclusive */
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  /** Message and details, case-insensitive */
  q: z.string().trim().max(maxLogSearchLength).optional(),
});
export type LogFilter = z.output<typeof logFilterSchema>;

/** Newest first */
export const logListQuerySchema = logFilterSchema.extend({
  ...pageFields({ size: 50, max: maxLogPageSize }),
});
export type LogListQuery = z.output<typeof logListQuerySchema>;

export const logDownloadFormats = ["ndjson", "text"] as const;
export type LogDownloadFormat = (typeof logDownloadFormats)[number];

/** Oldest first, like the console */
export const logDownloadQuerySchema = logFilterSchema.extend({
  format: z.enum(logDownloadFormats).default("ndjson"),
});

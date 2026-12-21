import { z } from "zod";

/** From least to most severe; a configured level lets through itself and everything after it */
export const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof logLevels)[number];

/** What part of the server an entry comes from */
export const logAreas = ["startup", "http", "auth", "admin", "backups", "webhooks", "meal_plan", "email", "mcp", "live", "config", "imports"] as const;
export type LogArea = (typeof logAreas)[number];

export function isLogLevelAtLeast(level: LogLevel, minimum: LogLevel): boolean {
  return logLevels.indexOf(level) >= logLevels.indexOf(minimum);
}

/** The levels a minimum lets through, e.g. `warn` gives warn and error */
export function logLevelsFrom(minimum: LogLevel): LogLevel[] {
  return logLevels.slice(logLevels.indexOf(minimum));
}

/** One entry of `GET /api/v1/admin/logs` */
export interface LogEntry {
  id: number;
  /** ISO time */
  time: string;
  level: LogLevel;
  area: LogArea;
  message: string;
  /** Extra details; secrets are replaced with "[redacted]" before an entry is written */
  fields: Record<string, unknown>;
}

export const maxLogPageSize = 200;
export const maxLogSearchLength = 200;

/** The filters both the list and the download take */
export const logFilterSchema = z.object({
  /** Only this level */
  level: z.enum(logLevels).optional(),
  /** This level and the more severe ones */
  minLevel: z.enum(logLevels).optional(),
  area: z.enum(logAreas).optional(),
  /** ISO times; `from` is included, `to` is not */
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  /** Matches the message and the details, case-insensitive */
  q: z.string().trim().max(maxLogSearchLength).optional(),
});
export type LogFilter = z.output<typeof logFilterSchema>;

/** Query of `GET /api/v1/admin/logs`, newest first */
export const logListQuerySchema = logFilterSchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(maxLogPageSize).default(50),
});
export type LogListQuery = z.output<typeof logListQuerySchema>;

export const logDownloadFormats = ["ndjson", "text"] as const;
export type LogDownloadFormat = (typeof logDownloadFormats)[number];

/** Query of `GET /api/v1/admin/logs/download`, oldest first so the file reads like the console */
export const logDownloadQuerySchema = logFilterSchema.extend({
  format: z.enum(logDownloadFormats).default("ndjson"),
});

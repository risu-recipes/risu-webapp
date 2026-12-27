import { logAreas, logLevels } from "@risu/shared/log";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Kept within server.log_keep_* by logStore.ts. The id orders entries with equal milliseconds
export const logEntries = sqliteTable(
  "log_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    time: integer("time", { mode: "timestamp_ms" }).notNull(),
    level: text("level", { enum: logLevels }).notNull(),
    area: text("area", { enum: logAreas }).notNull(),
    message: text("message").notNull(),
    // Redacted before writing (lib/logging/redact.ts)
    fields: text("fields", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  },
  (table) => [index("log_entries_time_idx").on(table.time), index("log_entries_level_idx").on(table.level, table.time), index("log_entries_area_idx").on(table.area, table.time)]
);

export type LogEntryRow = typeof logEntries.$inferSelect;

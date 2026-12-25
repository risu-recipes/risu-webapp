import { reportReasons, reportResolutions, reportStatuses, reportTargetTypes } from "@risu/shared/report";
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// A report on public content. The target has no foreign key (it is a recipe, a profile or a collection)
// and the title and owner are copied, so the admin list still tells what was reported after it is gone.
export const reports = sqliteTable(
  "reports",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // The report outlives the reporter's account
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    // The server a report from a community came from, by the name it had then; it has no reporter
    reporterServer: text("reporter_server"),
    // Which one it is: several may have the same name
    reporterServerKey: text("reporter_server_key"),
    targetType: text("target_type", { enum: reportTargetTypes }).notNull(),
    targetId: text("target_id").notNull(),
    targetTitle: text("target_title").notNull(),
    targetOwnerId: text("target_owner_id").notNull(),
    targetOwnerName: text("target_owner_name").notNull(),
    reason: text("reason", { enum: reportReasons }).notNull(),
    note: text("note"),
    status: text("status", { enum: reportStatuses }).notNull().default("open"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    resolution: text("resolution", { enum: reportResolutions }),
    resolutionNote: text("resolution_note"),
    // Null for automatic closes
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    // One open report per reporter and target (a reporter who left has no id, so those never clash)
    uniqueIndex("reports_open_unique").on(table.reporterId, table.targetType, table.targetId).where(sql`${table.status} = 'open'`),
    index("reports_target_idx").on(table.targetType, table.targetId),
    index("reports_status_idx").on(table.status, table.createdAt),
  ]
);

export type ReportRow = typeof reports.$inferSelect;

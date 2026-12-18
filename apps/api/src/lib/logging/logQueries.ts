import type { Page } from "@risu/shared/admin";
import type { LogEntry, LogFilter, LogListQuery } from "@risu/shared/log";
import type { SQL } from "drizzle-orm";
import type { Db } from "../../db/connection";
import type { LogEntryRow } from "../../db/schema";
import { logLevelsFrom } from "@risu/shared/log";
import { and, asc, count, desc, eq, gt, gte, inArray, lt, or, sql } from "drizzle-orm";
import { logEntries } from "../../db/schema";
import { escapeLike } from "../search/escapeLike";
import { formatJson, formatText } from "./format";

export function toLogEntry(row: LogEntryRow): LogEntry {
  return { id: row.id, time: row.time.toISOString(), level: row.level, area: row.area, message: row.message, fields: row.fields };
}

/** The where clause for the filters both the list and the download take */
export function logFilterWhere(filter: LogFilter): SQL | undefined {
  const pattern = filter.q ? `%${escapeLike(filter.q.toLowerCase())}%` : undefined;
  return and(
    filter.level ? eq(logEntries.level, filter.level) : undefined,
    filter.minLevel ? inArray(logEntries.level, logLevelsFrom(filter.minLevel)) : undefined,
    filter.area ? eq(logEntries.area, filter.area) : undefined,
    filter.from ? gte(logEntries.time, new Date(filter.from)) : undefined,
    filter.to ? lt(logEntries.time, new Date(filter.to)) : undefined,
    pattern ? or(sql`lower(${logEntries.message}) like ${pattern} escape '\\'`, sql`lower(${logEntries.fields}) like ${pattern} escape '\\'`) : undefined
  );
}

/** One page of the kept entries, newest first */
export function listLogEntries(db: Db, query: LogListQuery): Page<LogEntry> {
  const where = logFilterWhere(query);
  const total = db.select({ value: count() }).from(logEntries).where(where).get()?.value ?? 0;
  const rows = db
    .select()
    .from(logEntries)
    .where(where)
    .orderBy(desc(logEntries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  return { items: rows.map(toLogEntry), total, page: query.page, pageSize: query.pageSize };
}

const downloadBatch = 500;

/** The matching entries as lines, oldest first, read in batches so a large log never sits in memory at once */
export function* logLines(db: Db, filter: LogFilter, format: "ndjson" | "text"): Generator<string> {
  const where = logFilterWhere(filter);
  let after = 0;
  while (true) {
    const rows = db.select().from(logEntries).where(and(where, gt(logEntries.id, after))).orderBy(asc(logEntries.id)).limit(downloadBatch).all();
    for (const row of rows) {
      const record = { time: row.time, level: row.level, area: row.area, message: row.message, fields: row.fields };
      yield `${format === "ndjson" ? formatJson(record) : formatText(record)}\n`;
    }
    if (rows.length < downloadBatch) {
      return;
    }
    after = rows.at(-1)!.id;
  }
}

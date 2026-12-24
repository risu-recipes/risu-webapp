import type { Db } from "../../db/connection";
import type { LogSink } from "./logger";
import process from "node:process";
import { dayMs } from "@risu/shared/calendarDate";
import { desc, lt } from "drizzle-orm";
import { logEntries } from "../../db/schema";

export interface LogRetention {
  /** Entries older than this many days are removed */
  keepDays: number;
  /** At most this many entries are kept, the newest; 0 keeps none */
  keepEntries: number;
}

/** Pruning runs after this many writes or this long after the last run, whichever comes first, and on the first write */
export const pruneEveryWrites = 100;
export const pruneEveryMs = 10 * 60 * 1000;

export function retentionOf(config: { server: { log_keep_days: number; log_keep_entries: number } }): LogRetention {
  return { keepDays: config.server.log_keep_days, keepEntries: config.server.log_keep_entries };
}

/** Removes entries past the age and count limits */
export function pruneLogEntries(db: Db, retention: LogRetention, now = Date.now()): void {
  if (retention.keepEntries === 0) {
    db.delete(logEntries).run();
    return;
  }
  db.delete(logEntries).where(lt(logEntries.time, new Date(now - retention.keepDays * dayMs))).run();
  const oldestKept = db.select({ id: logEntries.id }).from(logEntries).orderBy(desc(logEntries.id)).limit(1).offset(retention.keepEntries - 1).get();
  if (oldestKept) {
    db.delete(logEntries).where(lt(logEntries.id, oldestKept.id)).run();
  }
}

/**
 * The sink that keeps entries in the database for the admin logs page, pruned while it writes. A failed write
 * (a full disk, the database closing at shutdown) is reported once on stderr, never through the logger, so it
 * cannot feed on itself.
 */
export function createLogStore(db: Db, retention: LogRetention, now: () => number = Date.now): LogSink {
  let writes = 0;
  let lastPrune = 0;
  let complained = false;

  return (record) => {
    if (retention.keepEntries === 0) {
      return;
    }
    try {
      db.insert(logEntries).values({ time: record.time, level: record.level, area: record.area, message: record.message, fields: record.fields }).run();
      writes += 1;
      if (writes >= pruneEveryWrites || now() - lastPrune >= pruneEveryMs) {
        pruneLogEntries(db, retention, now());
        writes = 0;
        lastPrune = now();
      }
      complained = false;
    } catch (error) {
      if (!complained) {
        complained = true;
        process.stderr.write(`Could not keep a log entry in the database: ${(error as Error).message}\n`);
      }
    }
  };
}

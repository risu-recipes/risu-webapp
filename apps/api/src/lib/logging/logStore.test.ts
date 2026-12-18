import type { LogRecord } from "./format";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase } from "../../db/connection";
import { logEntries } from "../../db/schema";
import { createTestContext } from "../../test/createTestContext";
import { createLogStore, pruneEveryMs, pruneEveryWrites, pruneLogEntries } from "./logStore";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  // keep_entries 0 keeps the context's own logger out of the table, so only these tests write to it
  test = createTestContext({ RISU_SERVER_LOG_KEEP_ENTRIES: "0" });
});

afterEach(() => {
  test.cleanup();
});

const day = 24 * 60 * 60 * 1000;
const start = new Date("2026-12-18T09:00:00Z").getTime();

function record(message: string, time = new Date(start)): LogRecord {
  return { time, level: "info", area: "startup", message, fields: { n: message } };
}

const messages = () => test.ctx.db.select({ message: logEntries.message }).from(logEntries).all().map((row) => row.message);

describe("createLogStore", () => {
  it("writes entries with their details", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 14, keepEntries: 100 }, () => start);
    sink({ ...record("Signed in"), level: "warn", area: "auth", fields: { userId: "u1" } });
    expect(test.ctx.db.select().from(logEntries).all()).toEqual([{ id: expect.any(Number), time: new Date(start), level: "warn", area: "auth", message: "Signed in", fields: { userId: "u1" } }]);
  });

  it("keeps nothing with keepEntries 0", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 14, keepEntries: 0 }, () => start);
    sink(record("a"));
    expect(messages()).toEqual([]);
  });

  it("prunes to the newest entries every so many writes", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 14, keepEntries: 10 }, () => start);
    for (let index = 0; index < pruneEveryWrites + 5; index++) {
      sink(record(String(index)));
    }
    // The first write prunes, then the hundredth after it; what came after waits for the next round
    const kept = messages().map(Number);
    expect(kept.slice(0, 10)).toEqual([91, 92, 93, 94, 95, 96, 97, 98, 99, 100]);
    expect(kept).toHaveLength(14);
  });

  it("prunes old entries when enough time has passed since the last round", () => {
    let now = start;
    const sink = createLogStore(test.ctx.db, { keepDays: 2, keepEntries: 1000 }, () => now);
    sink(record("first"));
    now = start + 60_000;
    sink(record("three days old", new Date(start - 3 * day)));
    expect(messages()).toEqual(["first", "three days old"]);
    now = start + pruneEveryMs;
    sink(record("new", new Date(now)));
    expect(messages()).toEqual(["first", "new"]);
  });

  it("does not throw when the database is gone, and keeps logging afterwards", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 14, keepEntries: 100 }, () => start);
    closeDatabase(test.ctx.db);
    const write = process.stderr.write;
    const complaints: string[] = [];
    process.stderr.write = ((line: string) => complaints.push(line) > 0) as typeof process.stderr.write;
    try {
      expect(() => {
        sink(record("a"));
        sink(record("b"));
      }).not.toThrow();
    } finally {
      process.stderr.write = write;
    }
    expect(complaints).toHaveLength(1);
    expect(complaints[0]).toContain("Could not keep a log entry");
  });
});

describe("pruneLogEntries", () => {
  it("removes entries older than the days and beyond the count", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 365, keepEntries: 1000 }, () => start);
    sink(record("ten days old", new Date(start - 10 * day)));
    for (const message of ["1", "2", "3", "4"]) {
      sink(record(message));
    }
    pruneLogEntries(test.ctx.db, { keepDays: 7, keepEntries: 3 }, start);
    expect(messages()).toEqual(["2", "3", "4"]);
  });

  it("empties the table with keepEntries 0", () => {
    const sink = createLogStore(test.ctx.db, { keepDays: 365, keepEntries: 1000 }, () => start);
    sink(record("a"));
    pruneLogEntries(test.ctx.db, { keepDays: 7, keepEntries: 0 }, start);
    expect(messages()).toEqual([]);
  });
});

describe("the server's logger", () => {
  it("keeps entries at or above the level in the database, and none below it", () => {
    const own = createTestContext({ RISU_SERVER_LOG_LEVEL: "warn" });
    try {
      own.ctx.log.info("startup", "not kept");
      own.ctx.log.warn("auth", "kept", { password: "hunter2" });
      const rows = own.ctx.db.select().from(logEntries).all();
      expect(rows.map((row) => [row.level, row.message])).toEqual([["warn", "kept"]]);
      expect(rows[0]!.fields).toEqual({ password: "[redacted]" });
    } finally {
      own.cleanup();
    }
  });
});

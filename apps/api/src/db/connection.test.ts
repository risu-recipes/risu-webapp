import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase, openDatabase } from "./connection";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-db-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function pragma(db: ReturnType<typeof openDatabase>, name: string): unknown {
  const row = db.$client.query(`PRAGMA ${name}`).get() as Record<string, unknown>;
  return Object.values(row)[0];
}

describe("openDatabase", () => {
  it("creates the file and its folders", () => {
    const file = join(dir, "nested", "risu.db");
    const db = openDatabase(file);
    expect(existsSync(file)).toBe(true);
    closeDatabase(db);
  });

  it("sets WAL, foreign keys, busy timeout and synchronous NORMAL", () => {
    const db = openDatabase(join(dir, "risu.db"));
    expect(pragma(db, "journal_mode")).toBe("wal");
    expect(pragma(db, "foreign_keys")).toBe(1);
    expect(pragma(db, "busy_timeout")).toBe(5000);
    expect(pragma(db, "synchronous")).toBe(1);
    closeDatabase(db);
  });
});

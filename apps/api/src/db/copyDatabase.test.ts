import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase, openDatabase } from "./connection";
import { copyDatabase, databaseSize } from "./copyDatabase";

let dir: string;
let db: ReturnType<typeof openDatabase>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-copy-"));
  db = openDatabase(join(dir, "risu.db"));
  db.$client.run("CREATE TABLE note (text)");
  db.$client.run("INSERT INTO note VALUES ('hello')");
});

afterEach(() => {
  closeDatabase(db);
  rmSync(dir, { recursive: true, force: true });
});

describe("copyDatabase", () => {
  it("writes a whole copy, makes the folder and clears what a cut-off copy left behind", () => {
    const backups = join(dir, "backups");
    mkdirSync(backups);
    writeFileSync(join(backups, "daily-1.db.tmp"), "half");
    writeFileSync(join(backups, "daily-1.db.tmp-journal"), "");
    copyDatabase(db, join(backups, "copy.db"));
    expect(readdirSync(backups)).toEqual(["copy.db"]);
    const copy = openDatabase(join(backups, "copy.db"));
    expect(copy.$client.query("SELECT text FROM note").get()).toEqual({ text: "hello" });
    closeDatabase(copy);
  });

  it("leaves nothing behind when it fails", () => {
    const backups = join(dir, "backups");
    // The finished copy cannot take the name of a folder
    mkdirSync(join(backups, "copy.db"), { recursive: true });
    expect(() => copyDatabase(db, join(backups, "copy.db"))).toThrow();
    expect(readdirSync(backups)).toEqual(["copy.db"]);
  });
});

it("tells the size of the database in bytes", () => {
  expect(databaseSize(db)).toBeGreaterThanOrEqual(8192);
});

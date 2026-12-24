import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-household-timezone-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that drops the time zone of households", () => {
  it("keeps the household with its manager, members and invites", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_household_manager_timezone") });
    insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com", username: "ann", timezone: "Asia/Tokyo" });
    insertRow(db, "user", { id: "u2", name: "Ben", email: "ben@example.com", username: "ben" });
    insertRow(db, "households", { id: "h1", name: "Home", manager_user_id: "u1", timezone: "Europe/Berlin", created_at: 5 });
    insertRow(db, "household_members", { household_id: "h1", user_id: "u1" });
    insertRow(db, "household_members", { household_id: "h1", user_id: "u2" });
    insertRow(db, "household_invites", { id: "i1", household_id: "h1", token_hash: "hash", created_by: "u1" });
    runMigrations(db, options);
    const all = (query: string) => db.$client.query(query).all();
    const result = {
      households: all("SELECT * FROM households"),
      members: all("SELECT household_id, user_id FROM household_members ORDER BY user_id"),
      invites: all("SELECT id, household_id FROM household_invites"),
      manager: all("SELECT timezone FROM user WHERE id = 'u1'"),
    };
    closeDatabase(db);
    expect(result).toEqual({
      households: [{ id: "h1", name: "Home", manager_user_id: "u1", created_at: 5 }],
      members: [{ household_id: "h1", user_id: "u1" }, { household_id: "h1", user_id: "u2" }],
      invites: [{ id: "i1", household_id: "h1" }],
      manager: [{ timezone: "Asia/Tokyo" }],
    });
  });
});

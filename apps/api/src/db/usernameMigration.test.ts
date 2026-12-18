import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase, openDatabase } from "./connection";
import { migrationsFolder, runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-usernames-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The real migrations up to, not including, the one that adds usernames */
function folderBeforeUsernames(): string {
  const folder = join(dir, "before");
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const at = journal.entries.findIndex((entry: { tag: string }) => entry.tag.endsWith("_usernames"));
  journal.entries = journal.entries.slice(0, at);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

/** Users as they were before usernames: [id, account name, display name, created at] */
function migrateWithUsers(users: Array<[string, string, string | null, number]>): Map<string, string> {
  const db = openDatabase(join(dir, "risu.db"));
  runMigrations(db, { ...options, folder: folderBeforeUsernames() });
  for (const [id, name, displayName, createdAt] of users) {
    db.$client.run("INSERT INTO user (id, name, email, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [id, name, `${id}@example.com`, displayName, createdAt, createdAt]);
  }
  // Rows that point at a user (with ON DELETE CASCADE) must survive the table rebuild
  db.$client.run("INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id) VALUES ('s1', 0, 't1', 0, 0, 'u1')");
  runMigrations(db, options);
  const rows = db.$client.query("SELECT id, username FROM user").all() as Array<{ id: string; username: string }>;
  expect(db.$client.query("SELECT user_id FROM session WHERE id = 's1'").get()).toEqual({ user_id: "u1" });
  closeDatabase(db);
  return new Map(rows.map((row) => [row.id, row.username]));
}

describe("the username migration", () => {
  it("makes a username from the display name, else the account name", () => {
    const usernames = migrateWithUsers([
      ["u1", "anna", "Anna Weber", 1],
      ["u2", "Jürgen Müller", null, 2],
      ["u3", "x", "  ", 3],
      ["u4", "Chloé O'Brien", "", 4],
    ]);
    expect(usernames.get("u1")).toBe("anna-weber");
    expect(usernames.get("u2")).toBe("juergen-mueller");
    expect(usernames.get("u3")).toBe("user-x");
    expect(usernames.get("u4")).toBe("chloe-o-brien");
  });

  it("numbers taken names by age, skips reserved ones and has a fallback for names without letters", () => {
    const usernames = migrateWithUsers([
      ["u1", "Anna", null, 1],
      ["u2", "anna", null, 2],
      ["u3", "ANNA", null, 3],
      ["u4", "Admin", null, 4],
      ["u5", "李小龙", null, 5],
      ["u6", "!!!", null, 6],
      ["u7", "-Leo_", null, 7],
    ]);
    expect([usernames.get("u1"), usernames.get("u2"), usernames.get("u3")]).toEqual(["anna", "anna2", "anna3"]);
    expect(usernames.get("u4")).toBe("admin2");
    expect([usernames.get("u5"), usernames.get("u6")]).toEqual(["user", "user2"]);
    expect(usernames.get("u7")).toBe("leo");
  });

  it("keeps names within 30 characters, also with a number", () => {
    const long = "a".repeat(40);
    const usernames = migrateWithUsers([
      ["u1", long, null, 1],
      ["u2", long, null, 2],
    ]);
    expect(usernames.get("u1")).toBe("a".repeat(30));
    expect(usernames.get("u2")).toBe(`${"a".repeat(29)}2`);
  });

  it("gives a numbered name that someone already has as it is a random ending, so every username is unique", () => {
    const usernames = migrateWithUsers([
      ["u1", "anna2", null, 1],
      ["u2", "Anna", null, 2],
      ["u3", "Anna", null, 3],
    ]);
    expect(usernames.get("u1")).toBe("anna2");
    expect(usernames.get("u2")).toBe("anna");
    expect(usernames.get("u3")).toMatch(/^anna2-[0-9a-f]{8}$/);
    expect(new Set(usernames.values()).size).toBe(3);
  });

  it("gives the placeholder for deleted users its reserved username", () => {
    const usernames = migrateWithUsers([
      ["u1", "Deleted user", null, 1],
      ["deleted-user", "Deleted user", null, 0],
    ]);
    expect(usernames.get("deleted-user")).toBe("deleted-user");
    expect(usernames.get("u1")).toBe("deleted-user2");
  });

  it("leaves the column NOT NULL and unique", () => {
    migrateWithUsers([["u1", "Anna", null, 1]]);
    const db = openDatabase(join(dir, "risu.db"));
    expect(() => db.$client.run("INSERT INTO user (id, name, email) VALUES ('u9', 'x', 'x@example.com')")).toThrow(/NOT NULL/);
    expect(() => db.$client.run("INSERT INTO user (id, name, email, username) VALUES ('u9', 'x', 'x@example.com', 'anna')")).toThrow(/UNIQUE/);
    closeDatabase(db);
  });
});

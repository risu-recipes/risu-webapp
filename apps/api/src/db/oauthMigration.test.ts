import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-oauth-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };
const namesOf = (rows: unknown[]) => (rows as Array<{ name: string }>).map((row) => row.name);

describe("the migration that adds connected AIs (OAuth)", () => {
  it("adds the empty tables, keeps API keys as they were, and removes connections and their old tokens with their user", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_oauth") });
    insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com", username: "ann" });
    insertRow(db, "api_keys", { id: "k1", user_id: "u1", name: "Script", prefix: "risu_abc", key_hash: "h", scopes: "[\"recipes:read\"]", created_at: 1 });
    runMigrations(db, options);
    const tables = namesOf(db.$client.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'oauth_%' ORDER BY name").all());
    const grantColumns = namesOf(db.$client.query("SELECT name FROM pragma_table_info('oauth_grants')").all());
    const keys = db.$client.query("SELECT id, scopes FROM api_keys").all();
    db.$client.run("INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES ('c1', 'Claude', '[]', 1)");
    db.$client.run("INSERT INTO oauth_grants (id, user_id, client_id, scopes, access_token_hash, access_token_expires_at, refresh_token_hash, redirect_uri, created_at) VALUES ('g1', 'u1', 'c1', '[]', 'a', 1, 'r', 'https://claude.ai/cb', 1)");
    db.$client.run("INSERT INTO oauth_retired_refresh_tokens (token_hash, grant_id, retired_at) VALUES ('r0', 'g1', 1)");
    db.$client.run("DELETE FROM user WHERE id = 'u1'");
    const grants = db.$client.query("SELECT count(*) AS n FROM oauth_grants").get();
    const retired = db.$client.query("SELECT count(*) AS n FROM oauth_retired_refresh_tokens").get();
    closeDatabase(db);
    expect(tables).toEqual(["oauth_clients", "oauth_grants", "oauth_requests", "oauth_retired_refresh_tokens"]);
    expect(grantColumns).toEqual(["id", "user_id", "client_id", "scopes", "expires_at", "access_token_hash", "access_token_expires_at", "refresh_token_hash", "redirect_uri", "last_used_at", "created_at"]);
    expect(keys).toEqual([{ id: "k1", scopes: "[\"recipes:read\"]" }]);
    expect(grants).toEqual({ n: 0 });
    expect(retired).toEqual({ n: 0 });
  });
});

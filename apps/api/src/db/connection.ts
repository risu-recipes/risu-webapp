import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";

export type Db = ReturnType<typeof openDatabase>;

/** What `db.transaction` hands to its callback */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** For functions that only read: takes the database as well as a transaction */
export type Reader = Pick<Db, "select">;

/** For functions that read and write in the database or in a transaction of the caller */
export type Writer = Pick<Db, "select" | "insert" | "update" | "delete">;

/** Opens (creating it and its folder if needed) the SQLite file with the pragmas the app relies on */
export function openDatabase(file: string) {
  if (file !== ":memory:") {
    mkdirSync(dirname(file), { recursive: true });
  }
  const sqlite = new Database(file, { create: true, strict: true });
  try {
    sqlite.run("PRAGMA journal_mode = WAL");
    sqlite.run("PRAGMA foreign_keys = ON");
    sqlite.run("PRAGMA busy_timeout = 5000");
    sqlite.run("PRAGMA synchronous = NORMAL");
  } catch (error) {
    // Not a database, for example
    sqlite.close();
    throw error;
  }
  return drizzle(sqlite, { schema });
}

export function closeDatabase(db: Db): void {
  db.$client.close();
}

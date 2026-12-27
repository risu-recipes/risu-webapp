import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";

export type Db = ReturnType<typeof openDatabase>;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type Reader = Pick<Db, "select">;

export type Writer = Pick<Db, "select" | "insert" | "update" | "delete">;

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
    // E.g. not a database
    sqlite.close();
    throw error;
  }
  return drizzle(sqlite, { schema });
}

export function closeDatabase(db: Db): void {
  db.$client.close();
}

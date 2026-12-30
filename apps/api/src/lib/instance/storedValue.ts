import type { DbCtx } from "../../context";
import type { Writer } from "../../db/connection";
import { eq } from "drizzle-orm";
import { instanceSettings } from "../../db/schema";

/** Other keys in `instance_settings` than those of ./settings.ts */
type StoredKey = "ai" | "appVersion" | "backups" | "backupsDueAfter" | "peerKeys" | "restoredAt";

export function readStored({ db }: DbCtx, key: StoredKey): unknown {
  const row = db.select().from(instanceSettings).where(eq(instanceSettings.key, key)).get();
  return row && JSON.parse(row.value);
}

export function writeStored({ db }: { db: Writer }, key: StoredKey, value: unknown): void {
  const row = { key, value: JSON.stringify(value) };
  db.insert(instanceSettings).values(row).onConflictDoUpdate({ target: instanceSettings.key, set: row }).run();
}

export function deleteStored({ db }: { db: Writer }, key: StoredKey): void {
  db.delete(instanceSettings).where(eq(instanceSettings.key, key)).run();
}

/** For reading before the migrations ran: a new database has no table yet */
export function hasStoredValues({ db }: DbCtx): boolean {
  return db.$client.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'instance_settings'").get() !== null;
}

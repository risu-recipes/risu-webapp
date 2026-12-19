import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import { createContext } from "./createContext";
import { closeDatabase } from "./db/connection";
import { logEntries } from "./db/schema";
import { loadConfig } from "./lib/config/loadConfig";
import { createRecordingMailer } from "./lib/email/testMailer";
import { createLogger } from "./lib/logging/logger";

const dataDirs: string[] = [];

afterEach(() => {
  for (const dir of dataDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A context on `dataDir` (a fresh one unless given) with a quiet logger that has no sink yet, like the server's */
function start(env: Record<string, string> = {}, dataDir = mkdtempSync(join(tmpdir(), "risu-test-"))) {
  dataDirs.push(dataDir);
  const config = loadConfig({ RISU_SERVER_PUBLIC_URL: "https://recipes.example.com", RISU_STORAGE_DATA_DIR: dataDir, ...env });
  const log = createLogger({ level: config.server.log_level, print: () => {} });
  return { log, dataDir, open: () => createContext(config, { mailer: createRecordingMailer(false), webhooks: { autoRun: false }, log }).ctx };
}

const storedMessages = (ctx: ReturnType<ReturnType<typeof start>["open"]>) => ctx.db.select({ message: logEntries.message }).from(logEntries).all().map((row) => row.message);

describe("createContext", () => {
  it("stores the warnings and the start line logged before it, for the admin logs page", () => {
    const { log, open } = start();
    log.warn("config", "TZ is not set");
    log.info("startup", "Starting");
    const ctx = open();
    expect(storedMessages(ctx)).toEqual(expect.arrayContaining(["TZ is not set", "Starting"]));
    closeDatabase(ctx.db);
  });

  it("applies a lowered log_keep_entries to the entries already stored", () => {
    const first = start();
    const before = first.open();
    before.log.info("startup", "From an earlier run");
    expect(storedMessages(before)).toContain("From an earlier run");
    closeDatabase(before.db);

    const again = start({ RISU_SERVER_LOG_KEEP_ENTRIES: "0" }, first.dataDir);
    const ctx = again.open();
    expect(storedMessages(ctx)).toEqual([]);
    closeDatabase(ctx.db);
  });
});

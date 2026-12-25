import type { AppContext } from "../context";
import type { CommunityServiceDeps } from "../lib/communities/service";
import type { LogRecord } from "../lib/logging/format";
import type { WebhookServiceDeps } from "../lib/webhooks/service";
import type { RecordingMailer } from "./testMailer";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { createContext } from "../createContext";
import { closeDatabase, openDatabase } from "../db/connection";
import { runMigrations } from "../db/migrate";
import { loadConfig } from "../lib/config/loadConfig";
import { cancelFoodRefresh } from "../lib/foods/foodChanges";
import { createLogger } from "../lib/logging/logger";
import { createRecordingMailer } from "./testMailer";

export interface TestContext {
  ctx: AppContext;
  dataDir: string;
  /** The messages the app "sent"; email counts as set up when `RISU_EMAIL_SMTP_HOST` is in `env` */
  mail: RecordingMailer;
  /** Every entry the app logged at the configured level (info unless `RISU_SERVER_LOG_LEVEL` says otherwise) */
  logs: LogRecord[];
  /** Closes the database and removes the temp folder; call it in afterEach */
  cleanup: () => void;
}

const quickHash = (password: string) => `test$${new Bun.CryptoHasher("sha256").update(password).digest("hex")}`;

/** Better Auth hashes with scrypt on purpose (about 50 ms each time); that cost would be paid for every test account */
const fastPasswordHasher = {
  hash: async (password: string) => quickHash(password),
  verify: async ({ hash, password }: { hash: string; password: string }) => hash === quickHash(password),
};

let templateFile: string | undefined;

/**
 * Running every migration for each test made the suite slow, so they run once per process into a file that each test copies.
 * The migration tests build their own databases and do not use this.
 */
function migratedTemplate(): string {
  if (!templateFile) {
    const folder = mkdtempSync(join(tmpdir(), "risu-test-template-"));
    const file = join(folder, "risu.db");
    const db = openDatabase(file);
    runMigrations(db, { backupDir: join(folder, "backups"), keepBackups: 0 });
    // Closing checkpoints the WAL, so the file alone holds the whole schema
    closeDatabase(db);
    process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
    templateFile = file;
  }
  return templateFile;
}

/**
 * A migrated database and storage in a fresh temp folder; `env` overrides config values (rate limiting is off unless a
 * test turns it on). Webhooks only send when a test calls `ctx.webhooks.processDue()`, unless `webhooks` says otherwise,
 * and servers of a community only talk to each other when a test makes them.
 */
export function createTestContext(env: Record<string, string> = {}, webhooks: WebhookServiceDeps = {}, communities: CommunityServiceDeps = {}): TestContext {
  const dataDir = mkdtempSync(join(tmpdir(), "risu-test-"));
  const config = loadConfig({
    RISU_SERVER_PUBLIC_URL: "https://recipes.example.com",
    RISU_STORAGE_DATA_DIR: dataDir,
    // Tests sign in over and over from one address; the ones about rate limiting turn it on
    RISU_AUTH_RATE_LIMIT_ENABLED: "false",
    ...env,
  });
  // The context finds the schema up to date and only seeds the defaults
  mkdirSync(dirname(config.storage.database_file), { recursive: true });
  copyFileSync(migratedTemplate(), config.storage.database_file);
  const mail = createRecordingMailer(Boolean(config.email.smtp.host));
  // Entries are still kept in the database at the configured level; only the console stays quiet
  const log = createLogger({ level: config.server.log_level, print: () => {} });
  const logs: LogRecord[] = [];
  log.addSink((record) => logs.push(record));
  const { ctx } = createContext(config, { mailer: mail, passwordHasher: fastPasswordHasher, webhooks: { autoRun: false, ...webhooks }, communities: { autoRun: false, ...communities }, log });
  return {
    ctx,
    dataDir,
    mail,
    logs,
    cleanup() {
      cancelFoodRefresh(ctx);
      closeDatabase(ctx.db);
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

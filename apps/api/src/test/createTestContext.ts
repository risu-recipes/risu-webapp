import type { AppContext } from "../context";
import type { AiTransportDeps } from "../lib/ai/transport";
import type { CommunityServiceDeps } from "../lib/communities/service";
import type { LogRecord } from "../lib/logging/format";
import type { SourceServiceDeps } from "../lib/sources/service";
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
  /** Messages the app "sent"; email counts as set up when RISU_EMAIL_SMTP_HOST is in env */
  mail: RecordingMailer;
  /** Entries logged at the configured level (info unless RISU_SERVER_LOG_LEVEL says otherwise) */
  logs: LogRecord[];
  /** Closes the database and removes the temp folder; call in afterEach */
  cleanup: () => void;
}

const quickHash = (password: string) => `test$${new Bun.CryptoHasher("sha256").update(password).digest("hex")}`;

/** Real scrypt hashing (about 50 ms) would be paid for every test account */
const fastPasswordHasher = {
  hash: async (password: string) => quickHash(password),
  verify: async ({ hash, password }: { hash: string; password: string }) => hash === quickHash(password),
};

let templateFile: string | undefined;

/** Migrations run once per process into a file each test copies, for speed */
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

/** Rate limiting is off unless env turns it on; webhooks only send via ctx.webhooks.processDue() */
export function createTestContext(env: Record<string, string> = {}, webhooks: WebhookServiceDeps = {}, communities: CommunityServiceDeps = {}, sources: SourceServiceDeps = {}, ai: AiTransportDeps = {}): TestContext {
  const dataDir = mkdtempSync(join(tmpdir(), "risu-test-"));
  const config = loadConfig({
    RISU_SERVER_PUBLIC_URL: "https://recipes.example.com",
    RISU_STORAGE_DATA_DIR: dataDir,
    RISU_AUTH_RATE_LIMIT_ENABLED: "false",
    ...env,
  });
  mkdirSync(dirname(config.storage.database_file), { recursive: true });
  copyFileSync(migratedTemplate(), config.storage.database_file);
  const mail = createRecordingMailer(Boolean(config.email.smtp.host));
  // Only the console is quiet; entries are still kept in the database
  const log = createLogger({ level: config.server.log_level, print: () => {} });
  const logs: LogRecord[] = [];
  log.addSink((record) => logs.push(record));
  const { ctx } = createContext(config, { mailer: mail, passwordHasher: fastPasswordHasher, webhooks: { autoRun: false, ...webhooks }, communities: { autoRun: false, ...communities }, sources, ai, log });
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

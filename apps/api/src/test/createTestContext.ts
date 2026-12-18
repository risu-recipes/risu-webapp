import type { AppContext } from "../context";
import type { RecordingMailer } from "../lib/email/testMailer";
import type { LogRecord } from "../lib/logging/format";
import type { WebhookServiceDeps } from "../lib/webhooks/service";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createContext } from "../createContext";
import { closeDatabase } from "../db/connection";
import { loadConfig } from "../lib/config/loadConfig";
import { createRecordingMailer } from "../lib/email/testMailer";
import { createLogger } from "../lib/logging/logger";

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

/** A migrated database and storage in a fresh temp folder; `env` overrides config values (rate limiting is off unless a test turns it on) */
/** Webhooks only send when a test calls `ctx.webhooks.processDue()`, unless `webhooks` says otherwise */
export function createTestContext(env: Record<string, string> = {}, webhooks: WebhookServiceDeps = {}): TestContext {
  const dataDir = mkdtempSync(join(tmpdir(), "risu-test-"));
  const config = loadConfig({
    RISU_SERVER_PUBLIC_URL: "https://recipes.example.com",
    RISU_STORAGE_DATA_DIR: dataDir,
    // Tests sign in over and over from one address; the ones about rate limiting turn it on
    RISU_AUTH_RATE_LIMIT_ENABLED: "false",
    ...env,
  });
  const mail = createRecordingMailer(Boolean(config.email.smtp.host));
  // Entries are still kept in the database at the configured level; only the console stays quiet
  const log = createLogger({ level: config.server.log_level, print: () => {} });
  const logs: LogRecord[] = [];
  log.addSink((record) => logs.push(record));
  const { ctx } = createContext(config, { mailer: mail, webhooks: { autoRun: false, ...webhooks }, log });
  return {
    ctx,
    dataDir,
    mail,
    logs,
    cleanup() {
      closeDatabase(ctx.db);
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

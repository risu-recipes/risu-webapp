import type { AppContext } from "../context";
import type { RecordingMailer } from "../lib/email/testMailer";
import type { WebhookServiceDeps } from "../lib/webhooks/service";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createContext } from "../createContext";
import { closeDatabase } from "../db/connection";
import { loadConfig } from "../lib/config/loadConfig";
import { createRecordingMailer } from "../lib/email/testMailer";

export interface TestContext {
  ctx: AppContext;
  dataDir: string;
  /** The messages the app "sent"; email counts as set up when `RISU_EMAIL_SMTP_HOST` is in `env` */
  mail: RecordingMailer;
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
  const { ctx } = createContext(config, { mailer: mail, webhooks: { autoRun: false, ...webhooks } });
  return {
    ctx,
    dataDir,
    mail,
    cleanup() {
      closeDatabase(ctx.db);
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

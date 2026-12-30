import type { AppContext, DbCtx } from "./context";
import type { AiTransportDeps } from "./lib/ai/transport";
import type { AuthHooks } from "./lib/auth/hooks/authDeps";
import type { CommunityServiceDeps } from "./lib/communities/service";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { Logger } from "./lib/logging/logger";
import type { SourceServiceDeps } from "./lib/sources/service";
import type { WebhookServiceDeps } from "./lib/webhooks/service";
import { closeDatabase, openDatabase } from "./db/connection";
import { assertNotNewer, pendingMigrations, runMigrations } from "./db/migrate";
import { createAiService } from "./lib/ai/service";
import { revokeAllApiKeys } from "./lib/apiKeys/apiKeys";
import { createAuth } from "./lib/auth/createAuth";
import { resolveUserTopics } from "./lib/auth/liveTopics";
import { backupDirOf } from "./lib/backups/backups";
import { backupSettingsBeforeMigrating } from "./lib/backups/backupSettings";
import { createCommunityService } from "./lib/communities/service";
import { createMailer } from "./lib/email/mailer";
import { createImageService } from "./lib/images/imageService";
import { createImportJobs } from "./lib/imports/fromFile/importJobs";
import { completeDatabase } from "./lib/instance/completeDatabase";
import { hasStoredValues, readStored, writeStored } from "./lib/instance/storedValue";
import { notifyInstanceInviteAccepted } from "./lib/invites/inviteEvents";
import { createLive } from "./lib/live/live";
import { createLogger } from "./lib/logging/logger";
import { createLogStore, pruneLogEntries, retentionOf } from "./lib/logging/logStore";
import { revokeAllGrants } from "./lib/oauth/grants";
import { createSourceService } from "./lib/sources/service";
import { createDiskStorage } from "./lib/storage/diskStorage";
import { appVersion } from "./lib/version";
import { createWebhookService } from "./lib/webhooks/service";

type Config = ReturnType<typeof loadConfig>;

interface ContextOverrides {
  mailer?: Mailer;
  webhooks?: WebhookServiceDeps;
  communities?: CommunityServiceDeps;
  sources?: SourceServiceDeps;
  ai?: AiTransportDeps;
  /** False for tools that must not change the schema: they check `migration.pending` instead */
  migrate?: boolean;
  /** Built in index.ts to log start-up problems; else made from the config */
  log?: Logger;
  /** Unset in the command line tools */
  restart?: AppContext["restart"];
  /** Tests only: cheaper password hash */
  passwordHasher?: AuthHooks["passwordHasher"];
}

/** null for a new database */
function versionBeforeUpdate(ctx: DbCtx): string | null {
  const version = hasStoredValues(ctx) ? readStored(ctx, "appVersion") : undefined;
  return typeof version === "string" ? version : null;
}

/** Throws `DatabaseRefusedError` for a newer database */
export function createContext(config: Config, overrides: ContextOverrides = {}): { ctx: AppContext; migration: ReturnType<typeof runMigrations> } {
  const log = overrides.log ?? createLogger({ level: config.server.log_level, format: config.server.log_format });
  const db = openDatabase(config.storage.database_file);
  let migration: ReturnType<typeof runMigrations>;
  try {
    // Before any read: a newer version may store it differently
    assertNotNewer(db, backupDirOf(config));
    if (overrides.migrate === false) {
      migration = { pending: pendingMigrations(db) };
    } else {
      const { beforeUpdate, updateKeep } = backupSettingsBeforeMigrating({ db, config });
      migration = runMigrations(db, { backupDir: backupDirOf(config), keepBackups: beforeUpdate ? updateKeep : 0, version: versionBeforeUpdate({ db }) });
      writeStored({ db }, "appVersion", appVersion);
    }
  } catch (error) {
    closeDatabase(db);
    throw error;
  }
  // The table may not exist while migrations are pending
  if (migration.pending === 0 || overrides.migrate !== false) {
    const retention = retentionOf(config);
    // The store prunes only on writes, so apply a lowered limit (or keep_entries 0) at start
    pruneLogEntries(db, retention);
    // Added after pruning; also stores earlier entries (config warnings, start line)
    log.addSink(createLogStore(db, retention));
  }
  if (overrides.migrate !== false) {
    const matched = completeDatabase({ db, config });
    if (matched > 0) log.info("startup", `Matched the ingredients of ${matched} recipe(s) to foods`, { recipes: matched });
  }
  const storage = createDiskStorage(config.storage.images_dir);
  const mailer = overrides.mailer ?? createMailer(config.email, log);
  // Auth hooks need the finished context (live, mailer), which needs auth
  let ready: AppContext | undefined;
  const hooks: AuthHooks = {
    inviteAccepted: (inviteId, userId) => ready && notifyInstanceInviteAccepted(ready, inviteId, userId),
    sessionEnded: (session) => ready?.live.hub.closeSession(session.id),
    loggedOutEverywhere: (userId) => {
      if (ready) {
        revokeAllApiKeys(ready, userId);
        revokeAllGrants(ready, userId, "logged out everywhere");
      }
    },
    passwordHasher: overrides.passwordHasher,
    // A leaked password may have been used to connect an AI, so a change ends those connections; API keys are kept
    passwordChanged: (userId) => ready && revokeAllGrants(ready, userId, "password changed"),
  };
  const auth = createAuth({ config, db, mailer, log, hooks });
  const live = createLive({ resolveTopics: resolveUserTopics(db) }, log, { total: config.server.max_live_connections });
  const webhooks = createWebhookService({ db, config, live, mailer, log }, overrides.webhooks);
  const communities = createCommunityService({ db, config, live, mailer, log }, overrides.communities);
  const sources = createSourceService({ db, config, live, mailer, log }, overrides.sources);
  const ctx: AppContext = { config, db, auth, storage, images: createImageService(db, storage), live, mailer, webhooks, communities, sources, ai: createAiService({ log }, overrides.ai), log, imports: createImportJobs(config.storage.data_dir), restart: overrides.restart ?? (() => {}) };
  ready = ctx;
  return { ctx, migration };
}

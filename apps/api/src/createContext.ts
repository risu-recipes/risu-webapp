import type { AppContext } from "./context";
import type { AuthHooks } from "./lib/auth/createAuth";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { Logger } from "./lib/logging/logger";
import type { WebhookServiceDeps } from "./lib/webhooks/service";
import { closeDatabase, openDatabase } from "./db/connection";
import { assertNotNewer, pendingMigrations, runMigrations } from "./db/migrate";
import { revokeAllApiKeys } from "./lib/apiKeys/apiKeys";
import { createAuth } from "./lib/auth/createAuth";
import { resolveUserTopics } from "./lib/auth/liveTopics";
import { backupDirOf } from "./lib/backups/backups";
import { seedDefaultCategories } from "./lib/categories/defaultCategories";
import { fillCategoryMealShares } from "./lib/categories/mealShareFill";
import { createMailer } from "./lib/email/mailer";
import { mailLocale } from "./lib/email/templates";
import { refreshRecipeFoods } from "./lib/foods/recipeFoods";
import { createImageService } from "./lib/images/imageService";
import { createImportJobs } from "./lib/imports/importJobs";
import { readSettings } from "./lib/instance/settings";
import { notifyInstanceInviteAccepted } from "./lib/invites/inviteEvents";
import { seedDefaultLabels } from "./lib/labels/defaultLabels";
import { createLive } from "./lib/live/live";
import { createLogger } from "./lib/logging/logger";
import { createLogStore, pruneLogEntries, retentionOf } from "./lib/logging/logStore";
import { revokeAllGrants } from "./lib/oauth/grants";
import { createDiskStorage } from "./lib/storage/diskStorage";
import { createWebhookService } from "./lib/webhooks/service";

type Config = ReturnType<typeof loadConfig>;

interface ContextOverrides {
  mailer?: Mailer;
  webhooks?: WebhookServiceDeps;
  /** False for tools that must not change the schema: they check `migration.pending` instead */
  migrate?: boolean;
  /** The server's logger (index.ts makes it before the context, to log start-up problems); one is made from the config otherwise */
  log?: Logger;
  /** Tests only: a cheaper password hash (see `AuthHooks.passwordHasher`) */
  passwordHasher?: AuthHooks["passwordHasher"];
}

/** Opens the database, applies pending migrations and wires storage and services; throws `DatabaseNewerError` for a newer database */
export function createContext(config: Config, overrides: ContextOverrides = {}): { ctx: AppContext; migration: ReturnType<typeof runMigrations> } {
  const log = overrides.log ?? createLogger({ level: config.server.log_level, format: config.server.log_format });
  const db = openDatabase(config.storage.database_file);
  let migration: ReturnType<typeof runMigrations>;
  try {
    if (overrides.migrate === false) {
      assertNotNewer(db, backupDirOf(config));
      migration = { pending: pendingMigrations(db) };
    } else {
      migration = runMigrations(db, { backupDir: backupDirOf(config), keepBackups: config.storage.backups.keep });
    }
  } catch (error) {
    closeDatabase(db);
    throw error;
  }
  // A database that still waits for migrations may not have the table yet
  if (migration.pending === 0 || overrides.migrate !== false) {
    const retention = retentionOf(config);
    // The store only prunes while it writes, so a lowered limit (or keep_entries 0) applies at start as well
    pruneLogEntries(db, retention);
    // Added after the pruning: it also stores what was logged before it, like the config warnings and the start line
    log.addSink(createLogStore(db, retention));
  }
  if (overrides.migrate !== false) {
    const locale = mailLocale(undefined, readSettings({ db, config }).defaultLanguage);
    seedDefaultCategories(db, locale);
    // After the defaults, so a fresh instance keeps their shares and has nothing left to fill
    fillCategoryMealShares(db);
    seedDefaultLabels(db, locale);
    // After an update with a new food list (the first time: recipes from before foods existed), before requests come in
    const matched = refreshRecipeFoods({ db });
    if (matched > 0) log.info("startup", `Matched the ingredients of ${matched} recipe(s) to foods`, { recipes: matched });
  }
  const storage = createDiskStorage(config.storage.images_dir);
  const mailer = overrides.mailer ?? createMailer(config.email, log);
  // The auth hooks need the finished context (live and mailer), which needs auth
  let ready: AppContext | undefined;
  const auth = createAuth(config, db, mailer, log, {
    inviteAccepted: (inviteId, userId) => ready && notifyInstanceInviteAccepted(ready, inviteId, userId),
    sessionEnded: (session) => ready?.live.hub.closeSession(session.id),
    loggedOutEverywhere: (userId) => {
      if (ready) {
        revokeAllApiKeys(ready, userId);
        revokeAllGrants(ready, userId, "logged out everywhere");
      }
    },
    // A password that leaked may have been used to connect an AI; API keys stay as they are
    passwordHasher: overrides.passwordHasher,
    passwordChanged: (userId) => ready && revokeAllGrants(ready, userId, "password changed"),
  });
  const live = createLive({ resolveTopics: resolveUserTopics(db) }, log, { total: config.server.max_live_connections });
  const webhooks = createWebhookService({ db, config, live, mailer, log }, overrides.webhooks);
  const ctx: AppContext = { config, db, auth, storage, images: createImageService(db, storage), live, mailer, webhooks, log, imports: createImportJobs(config.storage.data_dir) };
  ready = ctx;
  return { ctx, migration };
}

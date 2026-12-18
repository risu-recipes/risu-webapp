import type { AppContext } from "./context";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { WebhookServiceDeps } from "./lib/webhooks/service";
import { closeDatabase, openDatabase } from "./db/connection";
import { assertNotNewer, pendingMigrations, runMigrations } from "./db/migrate";
import { revokeAllApiKeys } from "./lib/apiKeys/apiKeys";
import { createAuth } from "./lib/auth/createAuth";
import { resolveUserTopics } from "./lib/auth/liveTopics";
import { backupDirOf } from "./lib/backups/backups";
import { seedDefaultCategories } from "./lib/categories/defaultCategories";
import { createMailer } from "./lib/email/mailer";
import { mailLocale } from "./lib/email/templates";
import { createImageService } from "./lib/images/imageService";
import { readSettings } from "./lib/instance/settings";
import { notifyInstanceInviteAccepted } from "./lib/invites/inviteEvents";
import { seedDefaultLabels } from "./lib/labels/defaultLabels";
import { createLive } from "./lib/live/live";
import { createDiskStorage } from "./lib/storage/diskStorage";
import { createWebhookService } from "./lib/webhooks/service";

type Config = ReturnType<typeof loadConfig>;

interface ContextOverrides {
  mailer?: Mailer;
  webhooks?: WebhookServiceDeps;
  /** False for tools that must not change the schema: they check `migration.pending` instead */
  migrate?: boolean;
}

/** Opens the database, applies pending migrations and wires storage and services; throws `DatabaseNewerError` for a newer database */
export function createContext(config: Config, overrides: ContextOverrides = {}): { ctx: AppContext; migration: ReturnType<typeof runMigrations> } {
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
  if (overrides.migrate !== false) {
    const locale = mailLocale(undefined, readSettings({ db, config }).defaultLanguage);
    seedDefaultCategories(db, locale);
    seedDefaultLabels(db, locale);
  }
  const storage = createDiskStorage(config.storage.images_dir);
  const mailer = overrides.mailer ?? createMailer(config.email);
  // The auth hooks need the finished context (live and mailer), which needs auth
  let ready: AppContext | undefined;
  const auth = createAuth(config, db, mailer, {
    inviteAccepted: (inviteId, userId) => ready && notifyInstanceInviteAccepted(ready, inviteId, userId),
    sessionEnded: (session) => ready?.live.hub.closeSession(session.id),
    loggedOutEverywhere: (userId) => ready && revokeAllApiKeys(ready, userId),
  });
  const live = createLive({ resolveTopics: resolveUserTopics(auth, db) });
  const ctx: AppContext = { config, db, auth, storage, images: createImageService(db, storage), live, mailer, webhooks: createWebhookService({ db, config }, overrides.webhooks) };
  ready = ctx;
  return { ctx, migration };
}

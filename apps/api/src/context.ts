import type { Db } from "./db/connection";
import type { AiService } from "./lib/ai/service";
import type { Auth } from "./lib/auth/createAuth";
import type { CommunityService } from "./lib/communities/service";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { ImageService } from "./lib/images/imageService";
import type { ImportJobs } from "./lib/imports/fromFile/importJobs";
import type { Live } from "./lib/live/live";
import type { Logger } from "./lib/logging/logger";
import type { SourceService } from "./lib/sources/service";
import type { Storage } from "./lib/storage/storage";
import type { WebhookService } from "./lib/webhooks/service";

export interface AppContext {
  config: ReturnType<typeof loadConfig>;
  db: Db;
  auth: Auth;
  storage: Storage;
  images: ImageService;
  live: Live;
  mailer: Mailer;
  webhooks: WebhookService;
  communities: CommunityService;
  sources: SourceService;
  ai: AiService;
  log: Logger;
  imports: ImportJobs;
  /** Restarts after pending answers are sent; `beforeClosing` runs once nothing uses the database */
  restart: (beforeClosing?: () => void) => void;
}

/* Each slice contains the previous one, so wider contexts can call narrower functions */

export type DbCtx = Pick<AppContext, "db">;

/** For permission checks, reading rows and rate limits */
export type DbConfigCtx = Pick<AppContext, "db" | "config">;

/** Enough to notify someone; the webhook service is built from just these */
export type NotifyCtx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;

/** For domain services; `auth` and raw `storage` stay with the code that needs them */
export type ServiceCtx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "communities" | "sources" | "log">;

export type ImportsCtx = Pick<AppContext, "imports" | "log">;

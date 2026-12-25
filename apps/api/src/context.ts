import type { Db } from "./db/connection";
import type { Auth } from "./lib/auth/createAuth";
import type { CommunityService } from "./lib/communities/service";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { ImageService } from "./lib/images/imageService";
import type { ImportJobs } from "./lib/imports/fromFile/importJobs";
import type { Live } from "./lib/live/live";
import type { Logger } from "./lib/logging/logger";
import type { Storage } from "./lib/storage/storage";
import type { WebhookService } from "./lib/webhooks/service";

/** What routes and controllers get to work with */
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
  log: Logger;
  /** Imports from a file that wait to be run, run, or just finished */
  imports: ImportJobs;
  /** Stops the server in order and starts it again, once the answers on their way are out; `beforeClosing` runs when nothing uses the database any more */
  restart: (beforeClosing?: () => void) => void;
}

/*
 * Named slices of the context, so a function says how much of it it uses without a one-off `Pick`. Each one is
 * contained in the next, so a function can call any of the narrower kind with the context it has.
 */

/** Only the database */
export type DbCtx = Pick<AppContext, "db">;

/** The database and the settings: permission checks, reading rows and rate limits */
export type DbConfigCtx = Pick<AppContext, "db" | "config">;

/** What it takes to notify someone: the database, the settings, live events, mail and the log (the webhook service is built from just these) */
export type NotifyCtx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;

/** Everything the domain services use; sign-in (`auth`) and raw `storage` stay with the code that needs them */
export type ServiceCtx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "communities" | "log">;

/** The imports that wait or run, for the code that only looks after them */
export type ImportsCtx = Pick<AppContext, "imports" | "log">;

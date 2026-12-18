import type { Db } from "./db/connection";
import type { Auth } from "./lib/auth/createAuth";
import type { loadConfig } from "./lib/config/loadConfig";
import type { Mailer } from "./lib/email/mailer";
import type { ImageService } from "./lib/images/imageService";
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
  log: Logger;
}

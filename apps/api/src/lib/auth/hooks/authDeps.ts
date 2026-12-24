import type { AppContext } from "../../../context";
import type { Db } from "../../../db/connection";
import type { Mailer } from "../../email/mailer";
import type { Logger } from "../../logging/logger";

export interface AuthHooks {
  /** Someone signed up with an instance invite; `inviteId` is the invite that was used */
  inviteAccepted?: (inviteId: string, userId: string) => void;
  /** A session was deleted: signed out, revoked, or ended by a ban or a password reset */
  sessionEnded?: (session: { id: string; userId: string }) => void;
  /** The user logged out their other sessions (or all of them) themselves */
  loggedOutEverywhere?: (userId: string) => void;
  /** The password was changed, or reset with a reset link */
  passwordChanged?: (userId: string) => void;
  /** Tests swap the slow scrypt hash for a cheap one; the app always uses Better Auth's own */
  passwordHasher?: { hash: (password: string) => Promise<string>; verify: (data: { hash: string; password: string }) => Promise<boolean> };
}

/** What `createAuth` and the hooks it sets up work with */
export interface AuthDeps {
  config: Pick<AppContext["config"], "auth" | "server" | "defaults" | "email">;
  db: Db;
  mailer: Mailer;
  log: Logger;
  hooks: AuthHooks;
}

import type { AppContext } from "../../../context";
import type { Db } from "../../../db/connection";
import type { Mailer } from "../../email/mailer";
import type { Logger } from "../../logging/logger";

export interface AuthHooks {
  inviteAccepted?: (inviteId: string, userId: string) => void;
  /** Sign-out, revoke, ban or password reset */
  sessionEnded?: (session: { id: string; userId: string }) => void;
  loggedOutEverywhere?: (userId: string) => void;
  passwordChanged?: (userId: string) => void;
  /** Tests swap slow scrypt for a cheap hash */
  passwordHasher?: { hash: (password: string) => Promise<string>; verify: (data: { hash: string; password: string }) => Promise<boolean> };
}

export interface AuthDeps {
  config: Pick<AppContext["config"], "auth" | "server" | "defaults" | "email" | "demo">;
  db: Db;
  mailer: Mailer;
  log: Logger;
  hooks: AuthHooks;
}

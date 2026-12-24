import type { Db } from "../../../db/connection";
import type { Logger } from "../../logging/logger";
import type { AuthSession, AuthUser, HookContext } from "../types";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { clientIpOf } from "../authLog";
import { checkCountedPassword } from "./passwordLockout";

/** An account without a password (OIDC only) proves who it is by having signed in at most this long ago */
const freshSessionMinutes = 10;

export function isFreshSession(session: Pick<AuthSession, "createdAt">, now = new Date()): boolean {
  return now.getTime() - new Date(session.createdAt).getTime() <= freshSessionMinutes * 60 * 1000;
}

/** Why someone could not prove that they are the account's owner; the callers turn it into the error of their API */
export type ReauthFailure = { reason: "password_missing" | "password_wrong" | "session_too_old" } | { reason: "locked"; retryAfter: number };

interface ReauthDeps {
  db: Db;
  log: Logger;
  /** Better Auth's own context: of the request in a hook, else `auth.$context` */
  authContext: {
    internalAdapter: { findAccounts: (userId: string) => Promise<{ providerId: string; password?: string | null }[]> };
    password: { verify: (data: { hash: string; password: string }) => Promise<boolean> };
  };
}

/**
 * For steps a stolen session alone must not be able to take: asks for the current password when the account has one,
 * else for a recent sign-in. Null when it is really them.
 */
export async function reauthFailure({ db, log, authContext }: ReauthDeps, given: { user: Pick<AuthUser, "id" | "email">; session: Pick<AuthSession, "createdAt">; password: unknown; ip?: string }, now = new Date()): Promise<ReauthFailure | null> {
  const accounts = await authContext.internalAdapter.findAccounts(given.user.id);
  const hash = accounts.find((account) => account.providerId === "credential" && account.password)?.password;
  if (!hash) {
    return isFreshSession(given.session, now) ? null : { reason: "session_too_old" };
  }
  const { password } = given;
  // A missing password is not a guess, so it does not count towards the lockout
  if (typeof password !== "string" || !password) {
    return { reason: "password_missing" };
  }
  const check = await checkCountedPassword(db, log, given.user.email, () => authContext.password.verify({ hash, password }), given.ip);
  if (check.retryAfter > 0) {
    return { reason: "locked", retryAfter: check.retryAfter };
  }
  return check.ok ? null : { reason: "password_wrong" };
}

/** The same in a hook around Better Auth's routes (changing the email, unlinking a login), with its kind of error */
export async function requireReauth(db: Db, log: Logger, ctx: HookContext): Promise<void> {
  const current = await getSessionFromCtx(ctx);
  if (!current) {
    return;
  }
  const failure = await reauthFailure({ db, log, authContext: ctx.context }, { ...current, password: ctx.body?.currentPassword, ip: clientIpOf(ctx) });
  if (!failure) {
    return;
  }
  switch (failure.reason) {
    case "password_missing":
    case "password_wrong":
      throw new APIError("FORBIDDEN", { message: "Enter your current password", code: "WRONG_PASSWORD" });
    case "locked":
      throw new APIError("TOO_MANY_REQUESTS", { message: "Too many wrong passwords. Try again later.", code: "PASSWORD_LOCKED", retryAfter: failure.retryAfter }, { "Retry-After": String(failure.retryAfter) });
    case "session_too_old":
      throw new APIError("FORBIDDEN", { message: "Sign in again first", code: "REAUTH_REQUIRED" });
  }
}

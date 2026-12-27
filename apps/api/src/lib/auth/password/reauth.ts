import type { Db } from "../../../db/connection";
import type { Logger } from "../../logging/logger";
import type { AuthSession, AuthUser, HookContext } from "../types";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { clientIpOf } from "../authLog";
import { checkCountedPassword } from "./passwordLockout";

/** Accounts without a password (OIDC only) prove who they are by a sign-in at most this long ago */
const freshSessionMinutes = 10;

export function isFreshSession(session: Pick<AuthSession, "createdAt">, now = new Date()): boolean {
  return now.getTime() - new Date(session.createdAt).getTime() <= freshSessionMinutes * 60 * 1000;
}

export type ReauthFailure = { reason: "password_missing" | "password_wrong" | "session_too_old" } | { reason: "locked"; retryAfter: number };

interface ReauthDeps {
  db: Db;
  log: Logger;
  /** Request context in a hook, else `auth.$context` */
  authContext: {
    internalAdapter: { findAccounts: (userId: string) => Promise<{ providerId: string; password?: string | null }[]> };
    password: { verify: (data: { hash: string; password: string }) => Promise<boolean> };
  };
}

/** For steps a stolen session alone must not take: password, else recent sign-in. null when verified */
export async function reauthFailure({ db, log, authContext }: ReauthDeps, given: { user: Pick<AuthUser, "id" | "email">; session: Pick<AuthSession, "createdAt">; password: unknown; ip?: string }, now = new Date()): Promise<ReauthFailure | null> {
  const accounts = await authContext.internalAdapter.findAccounts(given.user.id);
  const hash = accounts.find((account) => account.providerId === "credential" && account.password)?.password;
  if (!hash) {
    return isFreshSession(given.session, now) ? null : { reason: "session_too_old" };
  }
  const { password } = given;
  // A missing password is no guess, so it does not count
  if (typeof password !== "string" || !password) {
    return { reason: "password_missing" };
  }
  const check = await checkCountedPassword(db, log, given.user.email, () => authContext.password.verify({ hash, password }), given.ip);
  if (check.retryAfter > 0) {
    return { reason: "locked", retryAfter: check.retryAfter };
  }
  return check.ok ? null : { reason: "password_wrong" };
}

/** The same for Better Auth routes, with its error type */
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

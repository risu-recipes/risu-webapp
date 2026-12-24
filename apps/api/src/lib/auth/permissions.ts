import type { SQL } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import type { AppEnv, AuthUser } from "./types";
import { isAdmin } from "@risu/shared/user";
import { sql } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { CodedHttpException } from "../http/errors";

/** A ban without an expiry is permanent; one with an expiry ends by itself */
export function isBanned(user: Pick<AuthUser, "banned" | "banExpires">, now = new Date()): boolean {
  if (!user.banned) {
    return false;
  }
  return !user.banExpires || user.banExpires > now;
}

/**
 * For `where` on the user table: accounts `isBanned` lets through. `banned` stays true after a temporary ban
 * ends until Better Auth clears it at the next sign-in, so the expiry is checked here too. `banned` can be NULL,
 * which means not banned.
 */
export function notBannedNow(now = new Date()): SQL {
  return sql`(${userTable.banned} is not true or (${userTable.banExpires} is not null and ${userTable.banExpires} <= ${now.getTime()}))`;
}

/** Throws 401 for visitors and 403 for banned users; returns the user otherwise */
export function assertActiveUser(user: AuthUser | null | undefined): AuthUser {
  if (!user) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  }
  if (isBanned(user)) {
    throw new CodedHttpException(403, "forbidden", "This account is banned");
  }
  return user;
}

export function assertAdmin(user: AuthUser | null | undefined): AuthUser {
  const active = assertActiveUser(user);
  if (!isAdmin(active)) {
    throw new CodedHttpException(403, "forbidden", "Admins only");
  }
  return active;
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  assertActiveUser(c.get("user"));
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  assertAdmin(c.get("user"));
  await next();
};

/** The signed-in user, or null for a visitor */
export type Viewer = Pick<AuthUser, "id"> | null;

/** Who is asking, for routes that visitors may use too: null for visitors, 403 for banned users */
export function viewerOf(c: { get: (key: "user") => AuthUser | null }): Viewer {
  const user = c.get("user");
  return user ? assertActiveUser(user) : null;
}

/** The signed-in, not banned user of a request that went through `requireUser` */
export function currentUser(c: { get: (key: "user") => AuthUser | null }): AuthUser {
  return assertActiveUser(c.get("user"));
}

import type { SQL } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import type { AppEnv, AuthUser } from "./types";
import { sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { user as userTable } from "../../db/schema";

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

export function isAdmin(user: Pick<AuthUser, "role">): boolean {
  return user.role === "admin";
}

/** Throws 401 for visitors and 403 for banned users; returns the user otherwise */
export function assertActiveUser(user: AuthUser | null | undefined): AuthUser {
  if (!user) {
    throw new HTTPException(401, { message: "Sign in first" });
  }
  if (isBanned(user)) {
    throw new HTTPException(403, { message: "This account is banned" });
  }
  return user;
}

export function assertAdmin(user: AuthUser | null | undefined): AuthUser {
  const active = assertActiveUser(user);
  if (!isAdmin(active)) {
    throw new HTTPException(403, { message: "Admins only" });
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

/** The signed-in, not banned user of a request that went through `requireUser` */
export function currentUser(c: { get: (key: "user") => AuthUser | null }): AuthUser {
  return assertActiveUser(c.get("user"));
}

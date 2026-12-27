import type { AdminUser, AdminUserPage, ResetLink, UserFilter } from "@risu/shared/admin";
import type { UserRole } from "@risu/shared/user";
import type { SQL } from "drizzle-orm";
import type { AppContext } from "../../context";
import type { Reader } from "../../db/connection";
import { and, count, desc, eq, not, or, sql } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { revokeAllApiKeys } from "../apiKeys/apiKeys";
import { assertNotLastAdmin, deleteAccount, oneAdminChangeAtATime } from "../auth/account/accounts";
import { isRealUser, realUserCount } from "../auth/account/deletedUser";
import { captureResetLink } from "../auth/password/resetLinks";
import { disableTwoFactor } from "../auth/password/twoFactor";
import { isBanned, notBannedNow } from "../auth/permissions";
import { mailFailure, sendResetPasswordMail } from "../email/mails";
import { CodedHttpException } from "../http/errors";
import { revokeInvitesOf } from "../invites/invites";
import { disableCalendarFeed } from "../mealPlan/calendarFeed";
import { revokeAllGrants } from "../oauth/grants";
import { escapeLike } from "../search/escapeLike";
import { recipeCountsByUser } from "./userCounts";

type UserRow = typeof userTable.$inferSelect;

function toAdminUser(row: UserRow, recipeCount: number): AdminUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    username: row.username,
    displayName: row.displayName,
    emailVerified: Boolean(row.emailVerified),
    role: row.role,
    twoFactorEnabled: row.twoFactorEnabled === true,
    banned: isBanned(row),
    banReason: row.banReason,
    banExpires: row.banExpires?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    recipeCount,
  };
}

export function listUsers(ctx: AppContext, options: { q?: string; filter?: UserFilter; page: number; pageSize: number }): AdminUserPage {
  const term = options.q?.trim().toLowerCase();
  const pattern = term ? `%${escapeLike(term)}%` : undefined;
  const where = pattern
    ? or(
        sql`lower(${userTable.email}) like ${pattern} escape '\\'`,
        sql`lower(${userTable.name}) like ${pattern} escape '\\'`,
        sql`lower(coalesce(${userTable.displayName}, '')) like ${pattern} escape '\\'`,
        sql`${userTable.username} like ${pattern} escape '\\'`
      )
    : undefined;
  const searched = and(isRealUser, where);
  const countWhere = (extra?: SQL) => ctx.db.select({ value: count() }).from(userTable).where(and(searched, extra)).get()?.value ?? 0;
  const isAdminUser = eq(userTable.role, "admin");
  const isSuspended = not(notBannedNow());
  const counts = { all: countWhere(), admins: countWhere(isAdminUser), suspended: countWhere(isSuspended) };
  const total = counts[options.filter ?? "all"];
  const visible = and(searched, options.filter === "admins" ? isAdminUser : options.filter === "suspended" ? isSuspended : undefined);
  const rows = ctx.db
    .select()
    .from(userTable)
    .where(visible)
    .orderBy(desc(userTable.createdAt), userTable.id)
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
    .all();
  const recipeCounts = recipeCountsByUser(ctx.db, rows.map((row) => row.id));
  return { items: rows.map((row) => toAdminUser(row, recipeCounts.get(row.id) ?? 0)), total, page: options.page, pageSize: options.pageSize, counts };
}

function findUser(ctx: { db: Reader }, id: string): UserRow {
  const row = ctx.db.select().from(userTable).where(and(isRealUser, eq(userTable.id, id))).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "User not found");
  }
  return row;
}

function assertNotSelf(actorId: string, targetId: string, what: string): void {
  if (actorId === targetId) {
    throw new CodedHttpException(403, "own_account", `You cannot ${what} your own account`);
  }
}

export function loadAdminUser(ctx: AppContext, id: string): AdminUser {
  const row = findUser(ctx, id);
  return toAdminUser(row, recipeCountsByUser(ctx.db, [id]).get(id) ?? 0);
}

/* Not Better Auth's admin endpoints: they need a browser session, which API keys lack. Callers check the admin
   role */

/** Invites do not outlast their sender being admin */
function logRevokedInvites(ctx: AppContext, userId: string, count: number, reason: "role changed" | "banned"): void {
  if (count > 0) {
    ctx.log.info("admin", "Open invites of a user revoked", { userId, count, reason });
  }
}

// Synchronous transaction, one admin change at a time: two admins cannot demote or ban each other past the check
export function changeRole(ctx: AppContext, targetId: string, role: UserRole): Promise<AdminUser> {
  return oneAdminChangeAtATime(async () => {
    const revokedInvites = ctx.db.transaction((tx) => {
      const target = findUser({ db: tx }, targetId);
      if (target.role === role) {
        return 0;
      }
      if (role === "user") {
        assertNotLastAdmin(tx, target, "demote");
      }
      tx.update(userTable).set({ role, updatedAt: new Date() }).where(eq(userTable.id, targetId)).run();
      return role === "user" ? revokeInvitesOf(tx, targetId) : 0;
    });
    logRevokedInvites(ctx, targetId, revokedInvites, "role changed");
    return loadAdminUser(ctx, targetId);
  });
}

export function banUser(ctx: AppContext, actorId: string, targetId: string, options: { reason?: string; expiresAt?: Date }): Promise<AdminUser> {
  assertNotSelf(actorId, targetId, "ban");
  if (options.expiresAt && options.expiresAt.getTime() <= Date.now()) {
    throw new CodedHttpException(400, "validation_failed", "The ban must end in the future");
  }
  return oneAdminChangeAtATime(async () => {
    const revokedInvites = ctx.db.transaction((tx) => {
      const target = findUser({ db: tx }, targetId);
      assertNotLastAdmin(tx, target, "ban");
      tx.update(userTable)
        .set({ banned: true, banReason: options.reason?.trim() || null, banExpires: options.expiresAt ?? null, updatedAt: new Date() })
        .where(eq(userTable.id, targetId))
        .run();
      return revokeInvitesOf(tx, targetId);
    });
    logRevokedInvites(ctx, targetId, revokedInvites, "banned");
    const { internalAdapter } = await ctx.auth.$context;
    await internalAdapter.deleteUserSessions(targetId);
    // API keys stay for after the ban, but streams close; AI grants need fresh consent, so they go
    ctx.live.hub.closeUser(targetId);
    revokeAllGrants(ctx, targetId, "banned");
    // Banned users' public recipes leave peers' lists until unbanned
    ctx.communities.recipesChanged();
    return loadAdminUser(ctx, targetId);
  });
}

export async function unbanUser(ctx: AppContext, targetId: string): Promise<AdminUser> {
  findUser(ctx, targetId);
  const { internalAdapter } = await ctx.auth.$context;
  await internalAdapter.updateUser(targetId, { banned: false, banReason: null, banExpires: null, updatedAt: new Date() });
  ctx.communities.recipesChanged();
  return loadAdminUser(ctx, targetId);
}

/** Without SMTP nobody can confirm an address, and OIDC only links verified emails (SSO-only would be locked out) */
export async function markEmailVerified(ctx: AppContext, targetId: string): Promise<AdminUser> {
  findUser(ctx, targetId);
  const { internalAdapter } = await ctx.auth.$context;
  await internalAdapter.updateUser(targetId, { emailVerified: true, updatedAt: new Date() });
  return loadAdminUser(ctx, targetId);
}

/** For a lost authenticator. Not on one's own account: a stolen session alone could lower protection */
export function turnOffTwoFactor(ctx: AppContext, actorId: string, targetId: string): AdminUser {
  assertNotSelf(actorId, targetId, "turn off two-factor authentication for");
  const target = findUser(ctx, targetId);
  if (target.twoFactorEnabled === true) {
    disableTwoFactor(ctx, targetId);
    ctx.log.info("auth", "Two-factor authentication turned off by an admin", { userId: targetId, username: target.username, actorId });
  }
  return loadAdminUser(ctx, targetId);
}

export async function removeUser(ctx: AppContext, actorId: string, targetId: string): Promise<void> {
  assertNotSelf(actorId, targetId, "delete");
  findUser(ctx, targetId);
  await deleteAccount(ctx, targetId);
}

/** Also revokes AI grants and the calendar feed link, which may have been copied. Webhooks stay */
export async function revokeSessions(ctx: AppContext, targetId: string): Promise<void> {
  findUser(ctx, targetId);
  const { internalAdapter } = await ctx.auth.$context;
  await internalAdapter.deleteUserSessions(targetId);
  revokeAllApiKeys(ctx, targetId);
  revokeAllGrants(ctx, targetId, "logged out everywhere");
  disableCalendarFeed(ctx, targetId);
}

export async function createResetLink(ctx: AppContext, targetId: string): Promise<ResetLink> {
  const target = findUser(ctx, targetId);
  if (!ctx.config.auth.password_login) {
    throw new CodedHttpException(409, "conflict", "Password login is turned off");
  }
  const link = await captureResetLink(() => ctx.auth.api.requestPasswordReset({ body: { email: target.email } }));
  if (!link) {
    throw new Error("Better Auth made no reset link");
  }
  // With email, only the user gets the link: else an admin could sign in as them
  if (ctx.mailer.enabled) {
    try {
      await sendResetPasswordMail(ctx, { to: target.email, userLocale: target.locale, link: link.url });
    } catch (error) {
      throw mailFailure("The reset email", error);
    }
    return { link: null, expiresAt: link.expiresAt.toISOString() };
  }
  return { link: link.url, expiresAt: link.expiresAt.toISOString() };
}

export function countUsers(ctx: AppContext): { users: number; admins: number } {
  const admins = ctx.db.select({ value: count() }).from(userTable).where(and(isRealUser, eq(userTable.role, "admin"))).get()?.value ?? 0;
  return { users: realUserCount(ctx.db), admins };
}

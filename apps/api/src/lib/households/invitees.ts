import type { HouseholdInvitee, HouseholdInviteUser } from "@risu/shared/household";
import type { ServiceCtx } from "../../context";
import { maxInviteeResults } from "@risu/shared/household";
import { shownName } from "@risu/shared/user";
import { normalizeUsername } from "@risu/shared/username";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { householdInvites, householdMembers, user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/account/deletedUser";
import { isBanned, notBannedNow } from "../auth/permissions";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { escapeLike } from "../search/escapeLike";
import { publicAvatarOf } from "../users/owners";
import { requireManagedHousehold } from "./households";
import { isOpenInvite } from "./inviteRows";

export const inviteUserColumns = { id: userTable.id, name: userTable.name, username: userTable.username, displayName: userTable.displayName, image: userTable.image };

export function toInviteUser(row: { id: string; name: string; username: string; displayName: string | null; image: string | null }): HouseholdInviteUser {
  return { userId: row.id, username: row.username, displayName: shownName(row), avatarUrl: publicAvatarOf(row.image) };
}

/**
 * The account with exactly this username (any case), for an invite by username: the placeholder of deleted accounts
 * and banned accounts are not found, like their profiles. Counted per manager so the invite route cannot be used to
 * try out usernames in bulk.
 */
export function findByUsername(ctx: ServiceCtx, managerId: string, username: string) {
  limitAction(ctx, `household-invite-username:user:${managerId}`, rateLimits.usernameCheck);
  const row = ctx.db
    .select({ ...inviteUserColumns, banned: userTable.banned, banExpires: userTable.banExpires })
    .from(userTable)
    .where(and(eq(userTable.username, normalizeUsername(username)), isRealUser))
    .get();
  return row && !isBanned(row) ? row : undefined;
}

/** Shown name as people see it: the display name, else the name */
const shownNameSql = sql`coalesce(nullif(${userTable.displayName}, ''), ${userTable.name})`;

/**
 * People a manager may invite, for `term` (already cleaned, at least 2 characters): usernames that start with it
 * and shown names that contain it, any case. Exact username first, then username prefixes, then name matches, each
 * alphabetical by name. Emails are never searched. The placeholder of deleted accounts and banned accounts are left
 * out, like their profiles.
 */
export function searchInvitees(ctx: ServiceCtx, managerId: string, term: string, now = new Date()): HouseholdInvitee[] {
  const household = requireManagedHousehold(ctx.db, managerId);
  limitAction(ctx, `household-invitee-search:user:${managerId}`, rateLimits.inviteeSearch);
  const escaped = escapeLike(term.toLowerCase());
  const prefix = `${escaped}%`;
  const anywhere = `%${escaped}%`;
  const usernameStarts = sql`${userTable.username} like ${prefix} escape '\\'`;
  const nameContains = sql`lower(${shownNameSql}) like ${anywhere} escape '\\'`;
  const rank = sql`case when ${userTable.username} = ${term.toLowerCase()} then 0 when ${usernameStarts} then 1 else 2 end`;
  const rows = ctx.db
    .select(inviteUserColumns)
    .from(userTable)
    .where(and(isRealUser, notBannedNow(now), or(usernameStarts, nameContains)))
    .orderBy(rank, sql`lower(${shownNameSql})`, userTable.username)
    .limit(maxInviteeResults)
    .all();
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const members = new Set(ctx.db.select({ id: householdMembers.userId }).from(householdMembers).where(and(eq(householdMembers.householdId, household.id), inArray(householdMembers.userId, ids))).all().map((row) => row.id));
  const invited = new Set(
    ctx.db
      .select({ id: householdInvites.targetUserId })
      .from(householdInvites)
      // Not the invites by email: "invited" next to a name would tell the manager whose address it was
      .where(and(eq(householdInvites.householdId, household.id), inArray(householdInvites.targetUserId, ids), isNull(householdInvites.targetEmail), isOpenInvite(now)))
      .all()
      .map((row) => row.id)
  );
  return rows.map((row) => ({ ...toInviteUser(row), status: members.has(row.id) ? "member" : invited.has(row.id) ? "invited" : "invitable" }));
}

import type { CreatedHouseholdInvite, createHouseholdInviteSchema, HouseholdInvite, HouseholdInviteUser } from "@risu/shared/household";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { HouseholdInviteRow } from "../../db/schema";
import { daysFrom } from "@risu/shared/calendarDate";
import { defaultHouseholdInviteDays } from "@risu/shared/household";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { householdInvites, user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/account/deletedUser";
import { appUrl } from "../config/appUrl";
import { hashToken, newToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { deleteHouseholdInviteNotifications } from "../notifications/notifications";
import { notify } from "../notifications/notify";
import { shownNameOf } from "../users/owners";
import { publishInvitesChanged } from "./householdEvents";
import { requireManagedHousehold } from "./households";
import { findByUsername, inviteUserColumns, toInviteUser } from "./invitees";
import { inviteStatus, isOpenInvite } from "./inviteRows";
import { householdIdOf } from "./membership";

function inviteUsersOf(db: Db, rows: HouseholdInviteRow[]): Map<string, HouseholdInviteUser> {
  const ids = [...new Set(rows.flatMap((row) => (row.targetUserId && !row.targetEmail ? [row.targetUserId] : [])))];
  const users = db.select(inviteUserColumns).from(userTable).where(inArray(userTable.id, ids)).all();
  return new Map(users.map((row) => [row.id, toInviteUser(row)]));
}

function toInvite(invite: HouseholdInviteRow, users: Map<string, HouseholdInviteUser>, now: Date): HouseholdInvite {
  // The manager must not learn which account an address belongs to
  const targetUserId = invite.targetEmail ? null : invite.targetUserId;
  return {
    id: invite.id,
    status: inviteStatus(invite, now),
    targetUserId,
    targetUser: targetUserId ? users.get(targetUserId) ?? null : null,
    targetEmail: invite.targetEmail,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
  };
}

/** `byNameOnly` leaves out invites by email: whose address one is, is not for the manager to learn */
function hasOpenInvite(db: Db, householdId: string, userId: string, now: Date, { byNameOnly = false } = {}): boolean {
  const open = db
    .select({ id: householdInvites.id })
    .from(householdInvites)
    .where(and(eq(householdInvites.householdId, householdId), eq(householdInvites.targetUserId, userId), byNameOnly ? isNull(householdInvites.targetEmail) : undefined, isOpenInvite(now)))
    .get();
  return open !== undefined;
}

/** Unconfirmed accounts may not own the address, so the invite waits for whoever confirms it */
function confirmedAccountWith(db: Db, email: string) {
  return db
    .select({ id: userTable.id })
    .from(userTable)
    .where(and(eq(userTable.email, email), eq(userTable.emailVerified, true)))
    .get();
}

/** The account an invite names: by id or name it has to exist, by email it may not (yet) */
function targetOf(ctx: ServiceCtx, managerId: string, input: z.output<typeof createHouseholdInviteSchema>): { id: string } | undefined {
  const { db } = ctx;
  if (input.userId || input.username) {
    const named = input.userId
      ? db.select({ id: userTable.id }).from(userTable).where(and(eq(userTable.id, input.userId), isRealUser)).get()
      : findByUsername(ctx, managerId, input.username!);
    if (!named) {
      throw new CodedHttpException(404, "not_found", "User not found");
    }
    return named;
  }
  return input.email ? confirmedAccountWith(db, input.email.toLowerCase()) : undefined;
}

/** `requireTarget` for API keys: a link invite gives anyone holding it the household data */
export function createHouseholdInvite(
  ctx: ServiceCtx,
  managerId: string,
  input: z.output<typeof createHouseholdInviteSchema>,
  { requireTarget = false, now = new Date() }: { requireTarget?: boolean; now?: Date } = {}
): CreatedHouseholdInvite {
  if (requireTarget && !input.userId && !input.username && !input.email) {
    throw new CodedHttpException(403, "forbidden", "API keys can only invite a named person (userId, username or email). Invite links that anyone can use are made in the web app only.");
  }
  const { db } = ctx;
  const household = requireManagedHousehold(db, managerId);
  // Without mail no address is confirmed, so anyone could claim it first
  if (input.email && !ctx.mailer.enabled) {
    throw new CodedHttpException(409, "email_not_configured", "Invites by email need email to be set up on this server. Create an invite link instead.");
  }
  const email = input.email?.toLowerCase();
  const target = targetOf(ctx, managerId, input);
  // Limited before the checks, so probing costs budget; also per person, as a new household resets it
  limitAction(ctx, `household-invite:user:${managerId}`, rateLimits.householdInvite);
  limitAction(ctx, `household-invite:${household.id}`, rateLimits.householdInvite);
  const isMember = target !== undefined && householdIdOf(db, target.id) === household.id;
  // Repeats by email must not flood the person; a name invite after an email one errors on the second try
  const isRepeat = email !== undefined && target !== undefined && hasOpenInvite(db, household.id, target.id, now);
  // By email, never reveal whether the address has an account: invite either way
  if (!email && isMember) {
    throw new CodedHttpException(409, "conflict", "This person is already in your household");
  }
  // Email invites do not count: the answer would reveal the account behind the address
  if (!email && target !== undefined && hasOpenInvite(db, household.id, target.id, now, { byNameOnly: true })) {
    throw new CodedHttpException(409, "conflict", "This person already has an open invite to your household");
  }
  const token = newToken();
  const row = db
    .insert(householdInvites)
    .values({
      householdId: household.id,
      tokenHash: hashToken(token),
      // Bound now, so changing an unverified email later cannot take the invite
      targetUserId: target?.id ?? null,
      targetEmail: email ?? null,
      createdBy: managerId,
      expiresAt: daysFrom(now, input.expiresInDays ?? defaultHouseholdInviteDays),
      createdAt: now,
    })
    .returning()
    .get();
  if (target && !isMember) {
    publishInvitesChanged(ctx, target.id);
    if (!isRepeat) {
      notify(ctx, [target.id], "household_invite", { inviteId: row.id, householdName: household.name, inviterName: shownNameOf(db, managerId) });
    }
  }
  const link = appUrl(ctx.config, `/household/join?token=${token}`);
  return { ...toInvite(row, inviteUsersOf(db, [row]), now), token, link };
}

export function listHouseholdInvites(ctx: ServiceCtx, managerId: string, now = new Date()): HouseholdInvite[] {
  const household = requireManagedHousehold(ctx.db, managerId);
  const rows = ctx.db
    .select()
    .from(householdInvites)
    .where(and(eq(householdInvites.householdId, household.id), isOpenInvite(now)))
    .orderBy(desc(householdInvites.createdAt))
    .all();
  const users = inviteUsersOf(ctx.db, rows);
  return rows.map((row) => toInvite(row, users, now));
}

export function revokeHouseholdInvite(ctx: ServiceCtx, managerId: string, inviteId: string, now = new Date()): void {
  const household = requireManagedHousehold(ctx.db, managerId);
  const row = ctx.db
    .update(householdInvites)
    .set({ revokedAt: now })
    .where(and(eq(householdInvites.id, inviteId), eq(householdInvites.householdId, household.id), isNull(householdInvites.usedAt), isNull(householdInvites.revokedAt)))
    .returning()
    .get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Invite not found");
  }
  deleteHouseholdInviteNotifications(ctx, [row.id]);
  if (row.targetUserId) {
    publishInvitesChanged(ctx, row.targetUserId);
  }
}

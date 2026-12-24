import type { Household, ReceivedHouseholdInvite } from "@risu/shared/household";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { HouseholdInviteRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { and, count, desc, eq, isNull, ne, or } from "drizzle-orm";
import { householdInvites, householdMembers, households } from "../../db/schema";
import { hashToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";
import { deleteHouseholdInviteNotifications } from "../notifications/notifications";
import { notify } from "../notifications/notify";
import { shownNameOf } from "../users/owners";
import { publishHouseholdChanged, publishInvitesChanged } from "./householdEvents";
import { assertNotInHousehold, getHousehold } from "./households";
import { inviteStatus, isOpenInvite } from "./inviteRows";
import { householdIdOf } from "./membership";

type Invitee = Pick<AuthUser, "id" | "email" | "emailVerified">;

/**
 * Whether the invite is meant for this user: targeted at them, or open to anyone with the link. One sent to an
 * address that had no account yet needs that address verified, or whoever signed up with it first could take it.
 */
function isFor(invite: HouseholdInviteRow, user: Invitee): boolean {
  if (invite.targetUserId) {
    return invite.targetUserId === user.id;
  }
  return !invite.targetEmail || (user.emailVerified && invite.targetEmail === user.email.toLowerCase());
}

function notFound(): CodedHttpException {
  return new CodedHttpException(404, "not_found", "Invite not found or no longer valid");
}

/**
 * An open invite the user may act on; wrong user, used, expired and unknown all look the same. Only someone whose
 * own address it is learns that confirming the address is what is missing.
 */
function usableInvite(row: HouseholdInviteRow | undefined, user: Invitee, now: Date): HouseholdInviteRow {
  if (!row || inviteStatus(row, now) !== "open") {
    throw notFound();
  }
  if (!isFor(row, user)) {
    if (!row.targetUserId && !user.emailVerified && row.targetEmail === user.email.toLowerCase()) {
      throw new CodedHttpException(403, "email_not_verified", "Confirm your email address first, then open the invite again");
    }
    throw notFound();
  }
  return row;
}

function toReceived(db: Db, row: HouseholdInviteRow): ReceivedHouseholdInvite | null {
  const household = db.select().from(households).where(eq(households.id, row.householdId)).get();
  if (!household) {
    return null;
  }
  const memberCount = db.select({ value: count() }).from(householdMembers).where(eq(householdMembers.householdId, household.id)).get()?.value ?? 0;
  return { id: row.id, householdName: household.name, invitedBy: shownNameOf(db, row.createdBy), memberCount, expiresAt: row.expiresAt.toISOString() };
}

/**
 * Open invites aimed at the user (by id or email); link-only invites are not listed, they are used with their token.
 * An email invite can reach a member of the same household (the manager is not told it is theirs), so those are left out.
 */
export function listReceivedInvites(db: Db, user: Invitee, now = new Date()): ReceivedHouseholdInvite[] {
  const byEmail = user.emailVerified ? and(isNull(householdInvites.targetUserId), eq(householdInvites.targetEmail, user.email.toLowerCase())) : undefined;
  const ownHousehold = householdIdOf(db, user.id);
  return db
    .select()
    .from(householdInvites)
    .where(and(isOpenInvite(now), or(eq(householdInvites.targetUserId, user.id), byEmail), ownHousehold ? ne(householdInvites.householdId, ownHousehold) : undefined))
    .orderBy(desc(householdInvites.createdAt))
    .all()
    .map((row) => toReceived(db, row))
    .filter((invite) => invite !== null);
}

function findByToken(db: Db, token: string): HouseholdInviteRow | undefined {
  return db.select().from(householdInvites).where(eq(householdInvites.tokenHash, hashToken(token))).get();
}

/** What a link leads to, so the person can read what they join before confirming */
export function previewInvite(db: Db, user: Invitee, token: string, now = new Date()): ReceivedHouseholdInvite {
  const received = toReceived(db, usableInvite(findByToken(db, token), user, now));
  if (!received) {
    throw notFound();
  }
  return received;
}

function join(ctx: ServiceCtx, user: Invitee, row: HouseholdInviteRow, now: Date): Household {
  const { db } = ctx;
  db.transaction((tx) => {
    assertNotInHousehold(tx, user.id);
    // Single use: only one caller wins the claim
    const claimed = tx
      .update(householdInvites)
      .set({ usedAt: now, usedBy: user.id })
      .where(and(eq(householdInvites.id, row.id), isOpenInvite(now)))
      .returning({ id: householdInvites.id })
      .all();
    if (claimed.length !== 1) {
      throw notFound();
    }
    tx.insert(householdMembers).values({ householdId: row.householdId, userId: user.id, joinedAt: now }).run();
  });
  deleteHouseholdInviteNotifications(ctx, [row.id]);
  publishHouseholdChanged(ctx, row.householdId, [user.id]);
  const household = db.select({ name: households.name }).from(households).where(eq(households.id, row.householdId)).get();
  // The inviter may have left or been deleted since
  notify(ctx, [row.createdBy], "invite_accepted", { via: "household", userName: shownNameOf(db, user.id), householdName: household?.name });
  return getHousehold(ctx, user.id)!;
}

/** An open invite aimed at the user; one that is only a link needs its token, so it is not found by id */
function aimedInvite(db: Db, user: Invitee, inviteId: string, now: Date): HouseholdInviteRow {
  const invite = usableInvite(db.select().from(householdInvites).where(eq(householdInvites.id, inviteId)).get(), user, now);
  if (!invite.targetUserId && !invite.targetEmail) {
    throw notFound();
  }
  return invite;
}

/** The caller has already checked the `confirm` flag in the body */
export function acceptInviteById(ctx: ServiceCtx, user: Invitee, inviteId: string, now = new Date()): Household {
  return join(ctx, user, aimedInvite(ctx.db, user, inviteId, now), now);
}

export function acceptInviteByToken(ctx: ServiceCtx, user: Invitee, token: string, now = new Date()): Household {
  return join(ctx, user, usableInvite(findByToken(ctx.db, token), user, now), now);
}

export function declineInvite(ctx: ServiceCtx, user: Invitee, inviteId: string, now = new Date()): void {
  const invite = aimedInvite(ctx.db, user, inviteId, now);
  ctx.db.update(householdInvites).set({ declinedAt: now }).where(eq(householdInvites.id, invite.id)).run();
  deleteHouseholdInviteNotifications(ctx, [invite.id]);
  publishInvitesChanged(ctx, user.id);
}

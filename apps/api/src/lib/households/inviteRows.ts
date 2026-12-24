import type { HouseholdInviteStatus } from "@risu/shared/household";
import type { Reader, Writer } from "../../db/connection";
import type { HouseholdInviteRow } from "../../db/schema";
import { and, eq, gt, isNull } from "drizzle-orm";
import { householdInvites } from "../../db/schema";

export function inviteStatus(invite: HouseholdInviteRow, now: Date): HouseholdInviteStatus {
  if (invite.usedAt) {
    return "used";
  }
  if (invite.declinedAt) {
    return "declined";
  }
  if (invite.revokedAt) {
    return "revoked";
  }
  return invite.expiresAt <= now ? "expired" : "open";
}

/** For `where`: the invites `inviteStatus` calls open */
export function isOpenInvite(now: Date) {
  return and(isNull(householdInvites.usedAt), isNull(householdInvites.declinedAt), isNull(householdInvites.revokedAt), gt(householdInvites.expiresAt, now));
}

/** An open invite stops working when its creator no longer manages the household; answers the ids of the revoked invites */
export function revokeOpenInvitesBy(db: Writer, householdId: string, userId: string, now = new Date()): string[] {
  return db
    .update(householdInvites)
    .set({ revokedAt: now })
    .where(and(eq(householdInvites.householdId, householdId), eq(householdInvites.createdBy, userId), isOpenInvite(now)))
    .returning({ id: householdInvites.id })
    .all()
    .map((row) => row.id);
}

/** Ids of the open invites a user created, in any household, read before they go with the user or the household */
export function openInviteIdsBy(db: Reader, userId: string, now = new Date()): string[] {
  return db
    .select({ id: householdInvites.id })
    .from(householdInvites)
    .where(and(eq(householdInvites.createdBy, userId), isOpenInvite(now)))
    .all()
    .map((row) => row.id);
}

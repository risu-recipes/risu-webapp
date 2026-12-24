import type { createHouseholdSchema, Household, HouseholdMember, updateHouseholdSchema } from "@risu/shared/household";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { HouseholdRow } from "../../db/schema";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { shownName } from "@risu/shared/user";
import { and, asc, eq, gt, isNull, ne } from "drizzle-orm";
import { householdInvites, householdMembers, households, shoppingLists, user as userTable } from "../../db/schema";
import { deleteStaplesOf } from "../foods/staples";
import { CodedHttpException } from "../http/errors";
import { deleteMealPlansOf } from "../mealPlan/plans";
import { releaseRulesOf } from "../mealPlan/rules";
import { deleteHouseholdInviteNotifications } from "../notifications/notifications";
import { householdIdOf } from "../recipes/permissions";
import { publishHouseholdChanged } from "./householdEvents";

type Db = ServiceCtx["db"];

function membersOf(db: Db, householdId: string, managerUserId: string): HouseholdMember[] {
  return db
    .select({ userId: householdMembers.userId, joinedAt: householdMembers.joinedAt, name: userTable.name, username: userTable.username, displayName: userTable.displayName, image: userTable.image })
    .from(householdMembers)
    .innerJoin(userTable, eq(userTable.id, householdMembers.userId))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(asc(householdMembers.joinedAt), asc(householdMembers.userId))
    .all()
    .map((row) => ({
      userId: row.userId,
      username: row.username,
      displayName: shownName(row),
      avatarUrl: isOwnAvatarUrl(row.image) ? row.image : null,
      role: row.userId === managerUserId ? "manager" : "member",
      joinedAt: row.joinedAt.toISOString(),
    }));
}

function toHousehold(db: Db, row: HouseholdRow, viewerId: string): Household {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    role: row.managerUserId === viewerId ? "manager" : "member",
    members: membersOf(db, row.id, row.managerUserId),
  };
}

/** The household of a user, or null */
export function findHouseholdOf(db: Db, userId: string): HouseholdRow | null {
  const id = householdIdOf(db, userId);
  return id ? (db.select().from(households).where(eq(households.id, id)).get() ?? null) : null;
}

export function getHousehold(ctx: ServiceCtx, userId: string): Household | null {
  const row = findHouseholdOf(ctx.db, userId);
  return row ? toHousehold(ctx.db, row, userId) : null;
}

/** 404 for people outside a household, so the answer does not reveal which households exist */
export function requireHousehold(db: Db, userId: string): HouseholdRow {
  const row = findHouseholdOf(db, userId);
  if (!row) {
    throw new CodedHttpException(404, "not_found", "You are not in a household");
  }
  return row;
}

/** The household of a user who manages it; 404 outside a household, 403 for plain members */
export function requireManagedHousehold(db: Db, userId: string): HouseholdRow {
  const row = requireHousehold(db, userId);
  if (row.managerUserId !== userId) {
    throw new CodedHttpException(403, "forbidden", "Only the manager can do this");
  }
  return row;
}

/** An open invite stops working when its creator no longer manages the household; answers the ids of the revoked invites */
export function revokeOpenInvitesBy(db: Pick<Db, "update">, householdId: string, userId: string, now = new Date()): string[] {
  return db
    .update(householdInvites)
    .set({ revokedAt: now })
    .where(and(eq(householdInvites.householdId, householdId), eq(householdInvites.createdBy, userId), isOpenInvite(now)))
    .returning({ id: householdInvites.id })
    .all()
    .map((row) => row.id);
}

/** Ids of the open invites a user created, in any household, read before they go with the user or the household */
export function openInviteIdsBy(db: Pick<Db, "select">, userId: string, now = new Date()): string[] {
  return db
    .select({ id: householdInvites.id })
    .from(householdInvites)
    .where(and(eq(householdInvites.createdBy, userId), isOpenInvite(now)))
    .all()
    .map((row) => row.id);
}

/** The longest-standing member other than `userId`, who takes over when `userId` goes; null when nobody else is left */
export function successorOf(db: Pick<Db, "select">, householdId: string, userId: string): string | null {
  const row = db
    .select({ userId: householdMembers.userId })
    .from(householdMembers)
    .where(and(eq(householdMembers.householdId, householdId), ne(householdMembers.userId, userId)))
    .orderBy(asc(householdMembers.joinedAt))
    .get();
  return row?.userId ?? null;
}

/**
 * Who receives the household recipes of `userId` when the account goes: the household's manager, or the successor
 * when the user is the manager. Null without a household or without another member.
 */
export function householdHeirOf(db: Pick<Db, "select">, userId: string): string | null {
  const household = db
    .select({ id: households.id, managerUserId: households.managerUserId })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, userId))
    .get();
  if (!household) {
    return null;
  }
  return household.managerUserId !== userId ? household.managerUserId : successorOf(db, household.id, userId);
}

/** Deletes a household that has no members left, with its shopping list, meal plan and staples (invites and memberships cascade) */
export function deleteEmptyHousehold(tx: Pick<Db, "delete">, householdId: string): void {
  tx.delete(shoppingLists).where(and(eq(shoppingLists.ownerType, "household"), eq(shoppingLists.ownerId, householdId))).run();
  deleteMealPlansOf(tx, "household", householdId);
  deleteStaplesOf(tx, "household", householdId);
  tx.delete(households).where(eq(households.id, householdId)).run();
}

export function isOpenInvite(now: Date) {
  return and(isNull(householdInvites.usedAt), isNull(householdInvites.declinedAt), isNull(householdInvites.revokedAt), gt(householdInvites.expiresAt, now));
}

export function assertNotInHousehold(db: Pick<Db, "select">, userId: string): void {
  if (householdIdOf(db, userId)) {
    throw new CodedHttpException(409, "already_in_household", "You are already in a household");
  }
}

export function createHousehold(ctx: ServiceCtx, userId: string, input: z.output<typeof createHouseholdSchema>): Household {
  const { db } = ctx;
  const row = db.transaction((tx) => {
    assertNotInHousehold(tx, userId);
    const created = tx
      .insert(households)
      .values({ name: input.name, managerUserId: userId })
      .returning()
      .get();
    tx.insert(householdMembers).values({ householdId: created.id, userId }).run();
    return created;
  });
  publishHouseholdChanged(ctx, null, [userId]);
  return toHousehold(db, row, userId);
}

export function updateHousehold(ctx: ServiceCtx, userId: string, patch: z.output<typeof updateHouseholdSchema>): Household {
  const { db } = ctx;
  const current = requireManagedHousehold(db, userId);
  const row = db.update(households).set(patch).where(eq(households.id, current.id)).returning().get();
  publishHouseholdChanged(ctx, row.id);
  return toHousehold(db, row, userId);
}

/** A household's plan runs on its manager's time zone, so its members load the plan again when the manager changes theirs */
export function publishTimezoneChanged(ctx: ServiceCtx, userId: string): void {
  const household = findHouseholdOf(ctx.db, userId);
  if (household?.managerUserId === userId) {
    publishHouseholdChanged(ctx, household.id);
  }
}

/**
 * Drops the membership; the last member takes the household (and its shopping list) with them. Only the manager
 * creates invites, and a manager is never removed while others stay, so only the last one leaves open invites behind.
 */
function removeMembership(ctx: ServiceCtx, household: HouseholdRow, memberId: string): void {
  const goneInvites = ctx.db.transaction((tx) => {
    releaseRulesOf(tx, household.id, memberId);
    tx.delete(householdMembers).where(eq(householdMembers.userId, memberId)).run();
    const remaining = tx.select({ userId: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, household.id)).get();
    if (remaining) {
      return [];
    }
    const open = openInviteIdsBy(tx, memberId);
    deleteEmptyHousehold(tx, household.id);
    return open;
  });
  deleteHouseholdInviteNotifications(ctx, goneInvites);
  publishHouseholdChanged(ctx, household.id, [memberId]);
  // Their open connections still listen to the household; they reconnect without it
  ctx.live.hub.closeUser(memberId);
}

/** A manager hands the role over first, unless they are the last one in the household */
export function leaveHousehold(ctx: ServiceCtx, userId: string): void {
  const household = requireHousehold(ctx.db, userId);
  if (household.managerUserId === userId) {
    const others = ctx.db.select({ userId: householdMembers.userId }).from(householdMembers).where(and(eq(householdMembers.householdId, household.id), ne(householdMembers.userId, userId))).all();
    if (others.length > 0) {
      throw new CodedHttpException(409, "manager_must_hand_over", "Hand the manager role to another member before you leave");
    }
  }
  removeMembership(ctx, household, userId);
}

export function removeMember(ctx: ServiceCtx, managerId: string, memberId: string): Household {
  const household = requireManagedHousehold(ctx.db, managerId);
  if (memberId === managerId) {
    throw new CodedHttpException(409, "manager_must_hand_over", "Hand the manager role over and leave instead");
  }
  if (householdIdOf(ctx.db, memberId) !== household.id) {
    throw new CodedHttpException(404, "not_found", "Member not found");
  }
  removeMembership(ctx, household, memberId);
  return toHousehold(ctx.db, household, managerId);
}

export function handOverManager(ctx: ServiceCtx, managerId: string, memberId: string): Household {
  const { db } = ctx;
  const household = requireManagedHousehold(db, managerId);
  if (memberId === managerId || householdIdOf(db, memberId) !== household.id) {
    throw new CodedHttpException(404, "not_found", "Member not found");
  }
  const revoked = db.transaction((tx) => {
    tx.update(households).set({ managerUserId: memberId }).where(eq(households.id, household.id)).run();
    return revokeOpenInvitesBy(tx, household.id, managerId);
  });
  deleteHouseholdInviteNotifications(ctx, revoked);
  publishHouseholdChanged(ctx, household.id);
  return toHousehold(db, { ...household, managerUserId: memberId }, managerId);
}

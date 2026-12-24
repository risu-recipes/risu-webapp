import type { createHouseholdSchema, Household, HouseholdMember, updateHouseholdSchema } from "@risu/shared/household";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Db, Reader, Writer } from "../../db/connection";
import type { HouseholdRow } from "../../db/schema";
import { shownName } from "@risu/shared/user";
import { and, asc, eq, ne } from "drizzle-orm";
import { householdMembers, households, user as userTable } from "../../db/schema";
import { deleteStaplesOf } from "../foods/staples";
import { CodedHttpException } from "../http/errors";
import { deleteMealPlansOf } from "../mealPlan/plans";
import { releaseRulesOf } from "../mealPlan/rules";
import { deleteHouseholdInviteNotifications } from "../notifications/notifications";
import { deleteShoppingListsOf } from "../shopping/activeList";
import { publicAvatarOf } from "../users/owners";
import { publishHouseholdChanged } from "./householdEvents";
import { openInviteIdsBy, revokeOpenInvitesBy } from "./inviteRows";
import { householdIdOf } from "./membership";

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
      avatarUrl: publicAvatarOf(row.image),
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

/** The longest-standing member other than `userId`, who takes over when `userId` goes; null when nobody else is left */
export function successorOf(db: Reader, householdId: string, userId: string): string | null {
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
export function householdHeirOf(db: Reader, userId: string): string | null {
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
export function deleteEmptyHousehold(tx: Writer, householdId: string): void {
  const owner = { ownerType: "household", ownerId: householdId } as const;
  deleteShoppingListsOf(tx, owner);
  deleteMealPlansOf(tx, owner);
  deleteStaplesOf(tx, owner);
  tx.delete(households).where(eq(households.id, householdId)).run();
}

export function assertNotInHousehold(db: Reader, userId: string): void {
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

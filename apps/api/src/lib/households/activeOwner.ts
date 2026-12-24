import type { SQL } from "drizzle-orm";
import type { Reader } from "../../db/connection";
import type { mealPlans, OwnerType, shoppingLists, staples } from "../../db/schema";
import { householdTopic, userTopic } from "@risu/shared/live";
import { and, eq } from "drizzle-orm";
import { households } from "../../db/schema";
import { householdIdOf, memberIdsOfHousehold } from "./membership";

/** Whose meal plan, shopping list or staples it is: one user's or a household's. Their rows fit as they are */
export interface ActiveOwner {
  ownerType: OwnerType;
  ownerId: string;
}

/**
 * Whose shared data (shopping list, meal plan) a user works on: their household's while they are in one,
 * otherwise their own. Their own stays untouched meanwhile and comes back when they leave.
 */
export function activeOwnerOf(db: Reader, userId: string): ActiveOwner {
  const householdId = householdIdOf(db, userId);
  return householdId ? { ownerType: "household", ownerId: householdId } : { ownerType: "user", ownerId: userId };
}

/** For `where`: the row of `table` that belongs to `owner` */
export function ownedBy(table: typeof mealPlans | typeof shoppingLists | typeof staples, owner: ActiveOwner): SQL | undefined {
  return and(eq(table.ownerType, owner.ownerType), eq(table.ownerId, owner.ownerId));
}

/** The live topic of everyone who uses the owner's data: the household's, or the one user's */
export function topicOfOwner(owner: ActiveOwner): string {
  return owner.ownerType === "household" ? householdTopic(owner.ownerId) : userTopic(owner.ownerId);
}

/** Everyone who uses the owner's data: the members of the household, or the one user */
export function memberIdsOfOwner(db: Reader, owner: ActiveOwner): string[] {
  return owner.ownerType === "household" ? memberIdsOfHousehold(db, owner.ownerId) : [owner.ownerId];
}

/** The owner when it is a household; undefined for a user */
export function householdOfOwner(db: Reader, owner: ActiveOwner): { id: string; name: string } | undefined {
  return owner.ownerType === "household" ? db.select({ id: households.id, name: households.name }).from(households).where(eq(households.id, owner.ownerId)).get() : undefined;
}

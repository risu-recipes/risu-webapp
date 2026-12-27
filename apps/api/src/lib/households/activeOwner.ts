import type { SQL } from "drizzle-orm";
import type { Reader } from "../../db/connection";
import type { mealPlans, OwnerType, shoppingLists, staples } from "../../db/schema";
import { householdTopic, userTopic } from "@risu/shared/live";
import { and, eq } from "drizzle-orm";
import { households } from "../../db/schema";
import { householdIdOf, memberIdsOfHousehold } from "./membership";

/** Owner of a meal plan, shopping list or staples: one user or a household */
export interface ActiveOwner {
  ownerType: OwnerType;
  ownerId: string;
}

/** The household's while in one, else the user's own, which stays untouched meanwhile */
export function activeOwnerOf(db: Reader, userId: string): ActiveOwner {
  const householdId = householdIdOf(db, userId);
  return householdId ? { ownerType: "household", ownerId: householdId } : { ownerType: "user", ownerId: userId };
}

export function ownedBy(table: typeof mealPlans | typeof shoppingLists | typeof staples, owner: ActiveOwner): SQL | undefined {
  return and(eq(table.ownerType, owner.ownerType), eq(table.ownerId, owner.ownerId));
}

export function topicOfOwner(owner: ActiveOwner): string {
  return owner.ownerType === "household" ? householdTopic(owner.ownerId) : userTopic(owner.ownerId);
}

export function memberIdsOfOwner(db: Reader, owner: ActiveOwner): string[] {
  return owner.ownerType === "household" ? memberIdsOfHousehold(db, owner.ownerId) : [owner.ownerId];
}

export function householdOfOwner(db: Reader, owner: ActiveOwner): { id: string; name: string } | undefined {
  return owner.ownerType === "household" ? db.select({ id: households.id, name: households.name }).from(households).where(eq(households.id, owner.ownerId)).get() : undefined;
}

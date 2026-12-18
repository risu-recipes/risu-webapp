import type { Db } from "../../db/connection";
import { householdIdOf } from "../recipes/permissions";

export interface ActiveOwner {
  ownerType: "user" | "household";
  ownerId: string;
}

/**
 * Whose shared data (shopping list, meal plan) a user works on: their household's while they are in one,
 * otherwise their own. Their own stays untouched meanwhile and comes back when they leave.
 */
export function activeOwnerOf(db: Pick<Db, "select">, userId: string): ActiveOwner {
  const householdId = householdIdOf(db, userId);
  return householdId ? { ownerType: "household", ownerId: householdId } : { ownerType: "user", ownerId: userId };
}

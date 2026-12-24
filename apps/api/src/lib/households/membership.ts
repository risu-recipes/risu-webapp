import type { Reader } from "../../db/connection";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";

/** The household a user is in, null without one; takes a transaction as well as the database */
export function householdIdOf(db: Reader, userId: string): string | null {
  const row = db.select({ householdId: householdMembers.householdId }).from(householdMembers).where(eq(householdMembers.userId, userId)).get();
  return row?.householdId ?? null;
}

/** The user ids of a household as a subquery, for `inArray` filters */
export function memberIdsQuery(db: Reader, householdId: string) {
  return db.select({ id: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, householdId));
}

/** The user ids of a household */
export function memberIdsOfHousehold(db: Reader, householdId: string): string[] {
  return memberIdsQuery(db, householdId)
    .all()
    .map((row) => row.id);
}

/** The user ids of the user's own household (themselves included) as a subquery, null without one */
export function householdMembersOf(db: Reader, userId: string) {
  const household = householdIdOf(db, userId);
  return household ? memberIdsQuery(db, household) : null;
}

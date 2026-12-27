import type { Reader } from "../../db/connection";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";

export function householdIdOf(db: Reader, userId: string): string | null {
  const row = db.select({ householdId: householdMembers.householdId }).from(householdMembers).where(eq(householdMembers.userId, userId)).get();
  return row?.householdId ?? null;
}

export function memberIdsQuery(db: Reader, householdId: string) {
  return db.select({ id: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, householdId));
}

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

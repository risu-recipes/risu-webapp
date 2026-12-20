import type { Db } from "../../db/connection";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";

/** The user ids of a household as a subquery, for `inArray` filters */
export function memberIdsQuery(db: Pick<Db, "select">, householdId: string) {
  return db.select({ id: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, householdId));
}

/** The user ids of a household */
export function memberIdsOfHousehold(db: Pick<Db, "select">, householdId: string): string[] {
  return memberIdsQuery(db, householdId)
    .all()
    .map((row) => row.id);
}

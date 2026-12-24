import type { AppContext } from "../context";
import { eq } from "drizzle-orm";
import { householdMembers, households } from "../db/schema";

/** Puts people in one household, the first as its manager, without the invites a person needs; returns its id */
export function createHousehold(ctx: Pick<AppContext, "db">, members: { id: string; joinedAt?: Date }[], id = "h"): string {
  ctx.db.insert(households).values({ id, name: "Home", managerUserId: members[0].id }).run();
  ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: id, userId: member.id, joinedAt: member.joinedAt }))).run();
  return id;
}

/** Takes someone out of their household directly, without the clean-up and the events of leaving through the API */
export function leaveHousehold(ctx: Pick<AppContext, "db">, user: { id: string }): void {
  ctx.db.delete(householdMembers).where(eq(householdMembers.userId, user.id)).run();
}

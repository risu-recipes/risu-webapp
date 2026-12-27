import type { AppContext } from "../context";
import { eq } from "drizzle-orm";
import { householdMembers, households } from "../db/schema";

/** Skips the invites; the first member is the manager */
export function createHousehold(ctx: Pick<AppContext, "db">, members: { id: string; joinedAt?: Date }[], id = "h"): string {
  ctx.db.insert(households).values({ id, name: "Home", managerUserId: members[0].id }).run();
  ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: id, userId: member.id, joinedAt: member.joinedAt }))).run();
  return id;
}

/** Skips the clean-up and events of leaving through the API */
export function leaveHousehold(ctx: Pick<AppContext, "db">, user: { id: string }): void {
  ctx.db.delete(householdMembers).where(eq(householdMembers.userId, user.id)).run();
}

import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { memberIdsQuery } from "../households/membership";
import { and, eq, inArray, or } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/account/deletedUser";
import { notBannedNow } from "../auth/permissions";
import { householdMembersOf } from "../households/membership";
import { availableSavedIds } from "./saved";

/** The reader rules as SQL; must match `readerFor`. */

/** Household recipes, and Public ones by the `publicWhere` rules */
export function sharedByMembers(db: Db, memberIds: string[] | ReturnType<typeof memberIdsQuery>): SQL | undefined {
  return and(inArray(recipes.ownerId, memberIds), or(eq(recipes.visibility, "household"), publicWhere(db)));
}

/** Undefined without a household */
export function householdWhere(db: Db, viewerId: string): SQL | undefined {
  const members = householdMembersOf(db, viewerId);
  return members ? sharedByMembers(db, members) : undefined;
}

export function libraryWhere(ctx: ServiceCtx, viewerId: string): SQL | undefined {
  return or(
    eq(recipes.ownerId, viewerId),
    and(eq(recipes.visibility, "public"), inArray(recipes.id, availableSavedIds(ctx, viewerId))),
    householdWhere(ctx.db, viewerId)
  );
}

/** The "deleted user" placeholder is banned, but its recipes stay */
export function publicWhere(db: Db): SQL | undefined {
  const activeOwners = db.select({ id: userTable.id }).from(userTable).where(or(notBannedNow(), eq(userTable.id, deletedUserId)));
  return and(eq(recipes.visibility, "public"), inArray(recipes.ownerId, activeOwners));
}

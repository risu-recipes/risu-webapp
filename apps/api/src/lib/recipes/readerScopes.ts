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

/**
 * The reader rules as SQL, for lists: which recipes a viewer may see in a scope. `readerFor` checks one recipe;
 * these narrow a query to the same recipes.
 */

/** What the members of a household share: their Household recipes, and their Public ones as everyone sees them (see `publicWhere`) */
export function sharedByMembers(db: Db, memberIds: string[] | ReturnType<typeof memberIdsQuery>): SQL | undefined {
  return and(inArray(recipes.ownerId, memberIds), or(eq(recipes.visibility, "household"), publicWhere(db)));
}

/** What the members of the viewer's household share; undefined without one */
export function householdWhere(db: Db, viewerId: string): SQL | undefined {
  const members = householdMembersOf(db, viewerId);
  return members ? sharedByMembers(db, members) : undefined;
}

/** The library: the viewer's own recipes, the household's (see `householdWhere`) and the public ones they saved */
export function libraryWhere(ctx: ServiceCtx, viewerId: string): SQL | undefined {
  return or(
    eq(recipes.ownerId, viewerId),
    and(eq(recipes.visibility, "public"), inArray(recipes.id, availableSavedIds(ctx, viewerId))),
    householdWhere(ctx.db, viewerId)
  );
}

/** Every Public recipe of an owner who is not banned (the "deleted user" placeholder is banned, but its recipes stay) */
export function publicWhere(db: Db): SQL | undefined {
  const activeOwners = db.select({ id: userTable.id }).from(userTable).where(or(notBannedNow(), eq(userTable.id, deletedUserId)));
  return and(eq(recipes.visibility, "public"), inArray(recipes.ownerId, activeOwners));
}

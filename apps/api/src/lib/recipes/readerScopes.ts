import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import { and, eq, inArray, or } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { notBannedNow } from "../auth/permissions";
import { memberIdsQuery } from "../households/memberIds";
import { householdIdOf } from "./permissions";
import { availableSavedIds } from "./saved";

/**
 * The reader rules as SQL, for lists: which recipes a viewer may see in a scope. `readerFor` checks one recipe;
 * these narrow a query to the same recipes.
 */

/** The ids of the members of the user's household (themselves included), null without one */
export function householdMembersOf(db: ServiceCtx["db"], userId: string) {
  const household = householdIdOf(db, userId);
  return household ? memberIdsQuery(db, household) : null;
}

/** What the members of the viewer's household share: their Household and Public recipes; undefined without one */
export function householdWhere(db: ServiceCtx["db"], viewerId: string): SQL | undefined {
  const members = householdMembersOf(db, viewerId);
  return members ? and(inArray(recipes.ownerId, members), inArray(recipes.visibility, ["household", "public"])) : undefined;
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
export function publicWhere(db: ServiceCtx["db"]): SQL | undefined {
  const activeOwners = db.select({ id: userTable.id }).from(userTable).where(or(notBannedNow(), eq(userTable.id, deletedUserId)));
  return and(eq(recipes.visibility, "public"), inArray(recipes.ownerId, activeOwners));
}

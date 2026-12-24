import type { RecipeVisibility } from "@risu/shared/recipe";
import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import { deletedUserId } from "@risu/shared/user";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { householdIdOf } from "../households/membership";
import { readSettings } from "../instance/settings";

/** What decides who may read something: recipes and collections have both */
export interface SharedItem {
  ownerId: string;
  visibility: RecipeVisibility;
}

/**
 * Decides who may read a recipe or a collection. Lists have the same rule as SQL and must agree with it: `readerScopes.ts`
 * and `recipeList.ts` in `lib/recipes`, `collections.ts` and `collectionView.ts` in `lib/collections`. It is: the owner; members of the owner's household for
 * Household ones; anyone for Public ones, visitors only while the admin allows public content, unless the
 * owner is banned (the "deleted user" placeholder, banned so it cannot sign in, counts as active).
 * Admins get no extra access: their screens show counts only.
 *
 * Returns a check for many of them: the viewer's household, the setting and each owner are looked up once.
 */
export function readerFor(ctx: DbConfigCtx, viewer: Viewer): (item: SharedItem) => boolean {
  let publicContent: boolean | undefined;
  const households = new Map<string, string | null>();
  const active = new Map<string, boolean>();
  const householdOf = (userId: string) => {
    if (!households.has(userId)) {
      households.set(userId, householdIdOf(ctx.db, userId));
    }
    return households.get(userId)!;
  };
  const isActive = (ownerId: string) => {
    if (!active.has(ownerId)) {
      const owner = ctx.db.select({ banned: userTable.banned, banExpires: userTable.banExpires }).from(userTable).where(eq(userTable.id, ownerId)).get();
      active.set(ownerId, ownerId === deletedUserId || (owner !== undefined && !isBanned(owner)));
    }
    return active.get(ownerId)!;
  };
  return (item) => {
    if (viewer?.id === item.ownerId) {
      return true;
    }
    if (item.visibility === "public") {
      return (viewer !== null || (publicContent ??= readSettings(ctx).publicContent)) && isActive(item.ownerId);
    }
    if (!viewer || item.visibility !== "household") {
      return false;
    }
    const household = householdOf(item.ownerId);
    return household !== null && household === householdOf(viewer.id);
  };
}

export function canRead(ctx: DbConfigCtx, viewer: Viewer, item: SharedItem): boolean {
  return readerFor(ctx, viewer)(item);
}

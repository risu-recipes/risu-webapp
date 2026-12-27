import type { ServiceCtx } from "../../context";
import { and, eq, inArray, ne } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { ensureDeletedUser } from "../auth/account/deletedUser";
import { householdHeirOf } from "../households/households";
import { markSavedRecipesDeleted } from "./saved";

/** The create id belongs to the owner it came from, and could be taken by a recipe of the new one */
const movedTo = (ownerId: string) => ({ ownerId, createId: null });

/**
 * For account deletion: private recipes are deleted, public ones pass to the "deleted user" placeholder, and
 * household ones to the member who takes over, or are deleted when nobody is left
 */
export async function removeRecipesOfUser(ctx: ServiceCtx, userId: string): Promise<void> {
  const { db } = ctx;
  const heir = householdHeirOf(db, userId);
  if (heir) {
    db.update(recipes).set(movedTo(heir)).where(and(eq(recipes.ownerId, userId), eq(recipes.visibility, "household"))).run();
  }
  const doomed = db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.ownerId, userId), ne(recipes.visibility, "public")))
    .all();
  for (const { id } of doomed) {
    await ctx.images.removeRecipeImages(id);
  }
  const ids = doomed.map((recipe) => recipe.id);
  markSavedRecipesDeleted(db, ids);
  db.delete(recipes).where(inArray(recipes.id, ids)).run();
  if (db.select({ id: recipes.id }).from(recipes).where(eq(recipes.ownerId, userId)).get()) {
    db.update(recipes).set(movedTo(ensureDeletedUser(db))).where(eq(recipes.ownerId, userId)).run();
  }
}

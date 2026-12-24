import type { ServiceCtx } from "../../context";
import { and, eq, inArray, ne } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { ensureDeletedUser } from "../auth/account/deletedUser";
import { householdHeirOf } from "../households/households";
import { markSavedRecipesDeleted } from "./saved";

/** The create id belongs to the owner it came from, and could be taken by a recipe of the new one */
const movedTo = (ownerId: string) => ({ ownerId, createId: null });

/**
 * Account deletion: private recipes go with their images, public ones stay as recipes of the "deleted user"
 * placeholder, and household recipes pass to the household member who takes over (the placeholder is in no
 * household, so nobody could read them there). They go too when nobody else is in the household.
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

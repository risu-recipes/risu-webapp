import type { AppContext } from "../../context";
import { and, eq, inArray, ne } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { ensureDeletedUser } from "../auth/deletedUser";
import { markSavedRecipesDeleted } from "./saved";

/**
 * Account deletion: private and household recipes go with their images, public ones stay as recipes
 * of the "deleted user" placeholder.
 */
export async function removeRecipesOfUser(ctx: Pick<AppContext, "db" | "images">, userId: string): Promise<void> {
  const { db } = ctx;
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
    db.update(recipes).set({ ownerId: ensureDeletedUser(db) }).where(eq(recipes.ownerId, userId)).run();
  }
}

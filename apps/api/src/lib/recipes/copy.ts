import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { recipeCategories, recipes } from "../../db/schema";
import { recipeFoodsForSave } from "../foods/recipeFoods";
import { CodedHttpException } from "../http/errors";
import { shownNameOf } from "../users/owners";
import { emitRecipeEvent } from "../webhooks/events";
import { publishRecipeChanged } from "./recipeEvents";
import { setRecipeCategories } from "./recipeLinks";
import { readableRow } from "./recipeRows";
import { getRecipe } from "./recipeView";

/** Copying your own keeps its origin, so a private title never shows up as "based on". */
function originOf(original: RecipeRow, viewerId: string, ownerName: string): Pick<RecipeRow, "basedOnRecipeId" | "basedOnOwnerId" | "basedOnTitle" | "basedOnOwnerName" | "basedOnPeerKey"> {
  if (original.ownerId === viewerId) {
    return { basedOnRecipeId: original.basedOnRecipeId, basedOnOwnerId: original.basedOnOwnerId, basedOnTitle: original.basedOnTitle, basedOnOwnerName: original.basedOnOwnerName, basedOnPeerKey: original.basedOnPeerKey };
  }
  return { basedOnRecipeId: original.id, basedOnOwnerId: original.ownerId, basedOnTitle: original.title, basedOnOwnerName: ownerName, basedOnPeerKey: null };
}

/** A new private copy with its own image files. Labels, rating and cooked history stay behind. */
export async function copyRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): Promise<Recipe> {
  const original = readableRow(ctx, viewer, recipeId);
  if (original.ownerId !== viewer.id && original.visibility === "private") {
    throw new CodedHttpException(403, "forbidden", "Only public and household recipes can be copied");
  }
  const now = new Date();
  const id = crypto.randomUUID();
  const copy = ctx.db.transaction((tx) => {
    const { id: _id, ownerId: _owner, rating: _rating, createdAt: _created, updatedAt: _updated, createId: _createId, ...content } = original;
    const created = tx
      .insert(recipes)
      .values({
        ...content,
        id,
        ownerId: viewer.id,
        visibility: "private",
        rating: null,
        ...originOf(original, viewer.id, shownNameOf(ctx.db, original.ownerId)),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    const categories = tx.select({ id: recipeCategories.categoryId }).from(recipeCategories).where(eq(recipeCategories.recipeId, original.id)).all();
    setRecipeCategories(tx, id, categories.map((category) => category.id));
    recipeFoodsForSave(ctx, created).write(tx, id);
    return created;
  });
  try {
    await ctx.images.copyRecipeImages(original.id, id);
  } catch (error) {
    ctx.db.delete(recipes).where(eq(recipes.id, id)).run();
    await ctx.images.removeRecipeImages(id);
    throw error;
  }
  publishRecipeChanged(ctx, copy, ["private"]);
  emitRecipeEvent(ctx, "recipe.created", copy);
  return getRecipe(ctx, viewer, id);
}

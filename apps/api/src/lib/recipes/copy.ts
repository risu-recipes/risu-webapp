import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { shownName } from "@risu/shared/user";
import { eq } from "drizzle-orm";
import { recipeCategories, recipes, user as userTable } from "../../db/schema";
import { recipeFoodsForSave } from "../foods/recipeFoods";
import { CodedHttpException } from "../http/errors";
import { emitRecipeEvent } from "../webhooks/events";
import { publishRecipeChanged } from "./recipeEvents";
import { readableRow } from "./recipeRows";
import { getRecipe } from "./recipes";

/**
 * A copy of someone else's recipe points at it. A copy of your own keeps the origin your recipe had (none for
 * your own originals), so a title you only ever used in private never shows up as "based on".
 */
function originOf(original: RecipeRow, viewerId: string, ownerName: string): Pick<RecipeRow, "basedOnRecipeId" | "basedOnOwnerId" | "basedOnTitle" | "basedOnOwnerName"> {
  if (original.ownerId === viewerId) {
    return { basedOnRecipeId: original.basedOnRecipeId, basedOnOwnerId: original.basedOnOwnerId, basedOnTitle: original.basedOnTitle, basedOnOwnerName: original.basedOnOwnerName };
  }
  return { basedOnRecipeId: original.id, basedOnOwnerId: original.ownerId, basedOnTitle: original.title, basedOnOwnerName: ownerName };
}

/**
 * An editable copy: a new private recipe of the viewer with the same content, categories and its own copies of
 * the image files, so the original can go without breaking it. Own recipes, other people's public ones and the
 * Household ones of the viewer's household can be copied (`readableRow` already holds back the rest). Labels, rating and cooked history are personal and stay behind.
 */
export async function copyRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): Promise<Recipe> {
  const original = readableRow(ctx, viewer, recipeId);
  if (original.ownerId !== viewer.id && original.visibility === "private") {
    throw new CodedHttpException(403, "forbidden", "Only public and household recipes can be copied");
  }
  const owner = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, original.ownerId)).get()!;
  const now = new Date();
  const id = crypto.randomUUID();
  const copy = ctx.db.transaction((tx) => {
    const { id: _id, ownerId: _owner, rating: _rating, createdAt: _created, updatedAt: _updated, ...content } = original;
    const created = tx
      .insert(recipes)
      .values({
        ...content,
        id,
        ownerId: viewer.id,
        visibility: "private",
        rating: null,
        ...originOf(original, viewer.id, shownName(owner)),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    const categoryIds = tx.select({ id: recipeCategories.categoryId }).from(recipeCategories).where(eq(recipeCategories.recipeId, original.id)).all();
    if (categoryIds.length > 0) {
      tx.insert(recipeCategories).values(categoryIds.map(({ id: categoryId }) => ({ recipeId: id, categoryId }))).run();
    }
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

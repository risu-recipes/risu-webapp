import type { Recipe, RecipeInput } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Catalog } from "../foods/catalog";
import { and, eq } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { recipeFoodsForSave } from "../foods/recipeFoods";
import { CodedHttpException } from "../http/errors";
import { tellDevices } from "../live/tellDevices";
import { closeReportsOfRecipe } from "../reports/reports";
import { isSafeId } from "../storage/keys";
import { emitRecipeEvent } from "../webhooks/events";
import { assertCanLabel } from "./permissions";
import { publishRecipeChanged } from "./recipeEvents";
import { assertCategoriesExist, assertLabelsExist, setRecipeCategories, setUserRecipeLabels } from "./recipeLinks";
import { editableRow, readableRow } from "./recipeRows";
import { getRecipe, toRecipe } from "./recipeView";
import { hasSaved, markSavedRecipesDeleted, refreshSavedTitle } from "./saved";

/** Named one by one, so a new field does not compile until it is here and has a column */
function columnsOf(input: RecipeInput): Omit<RecipeInput, "categoryIds"> {
  return {
    title: input.title,
    description: input.description,
    language: input.language,
    visibility: input.visibility,
    difficulty: input.difficulty,
    rating: input.rating,
    prepTime: input.prepTime,
    cookingTime: input.cookingTime,
    amountsTo: input.amountsTo,
    ingredientCategories: input.ingredientCategories,
    stepCategories: input.stepCategories,
    note: input.note,
    sources: input.sources,
  };
}

/** A new recipe with its categories and foods, in one transaction */
function insertRecipe(ctx: ServiceCtx, ownerId: string, input: RecipeInput, createdAt: Date, more: Partial<Pick<RecipeRow, "createId" | "basedOnRecipeId" | "basedOnPeerKey" | "basedOnTitle" | "basedOnOwnerName">> = {}): { row: RecipeRow; catalog: Catalog } {
  const foods = recipeFoodsForSave(ctx, input);
  const row = ctx.db.transaction((tx) => {
    const created = tx
      .insert(recipes)
      .values({ id: crypto.randomUUID(), ownerId, ...columnsOf(foods.recipe), ...more, createdAt, updatedAt: createdAt })
      .returning()
      .get();
    setRecipeCategories(tx, created.id, input.categoryIds);
    foods.write(tx, created.id);
    return created;
  });
  return { row, catalog: foods.catalog };
}

export function createRecipe(ctx: ServiceCtx, viewer: { id: string }, input: RecipeInput, createId?: string): Recipe {
  assertCategoriesExist(ctx.db, input.categoryIds);
  const { row, catalog } = insertRecipe(ctx, viewer.id, input, new Date(), { createId });
  publishRecipeChanged(ctx, row, [row.visibility]);
  emitRecipeEvent(ctx, "recipe.created", row);
  return toRecipe(ctx, viewer, row, catalog);
}

/** The viewer's own recipe that an earlier try with this id created (see `recipeCreateSchema`), as it is now */
export function findCreatedRecipe(ctx: ServiceCtx, viewer: { id: string }, createId: string): Recipe | undefined {
  const row = ctx.db.select().from(recipes).where(and(eq(recipes.ownerId, viewer.id), eq(recipes.createId, createId))).get();
  return row && toRecipe(ctx, viewer, row);
}

/**
 * Saves a recipe of an import from a file for its new owner: like `createRecipe`, with the creation time of the file
 * and no webhook event (an import is not a recipe created by hand, and could send hundreds). Categories must exist.
 * The caller tells open devices with `publishRecipesImported` once everything is in. A copy from another server names its `origin`.
 */
export function insertImportedRecipe(ctx: ServiceCtx, ownerId: string, input: RecipeInput, createdAt: Date, origin?: Pick<RecipeRow, "basedOnRecipeId" | "basedOnPeerKey" | "basedOnTitle" | "basedOnOwnerName">): RecipeRow {
  return insertRecipe(ctx, ownerId, input, createdAt, origin).row;
}

const stepIds = (row: Pick<RecipeRow, "stepCategories">) => row.stepCategories.flatMap((group) => group.steps.map((step) => step.id));

const recipeChanged = () => new CodedHttpException(409, "recipe_changed", "The recipe changed since you opened it; reload it and make your changes again");

/**
 * Replaces the whole recipe (PUT); the owner and creation time stay. With `baseUpdatedAt` (the `updatedAt` the
 * edit started from) a recipe that changed since is refused with 409 `recipe_changed`, so a stale editor cannot
 * undo newer changes (or drop the pictures of steps it never saw).
 */
export async function updateRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, input: RecipeInput, baseUpdatedAt?: string): Promise<Recipe> {
  const before = editableRow(ctx, viewer, id);
  if (baseUpdatedAt !== undefined && Date.parse(baseUpdatedAt) !== before.updatedAt.getTime()) {
    throw recipeChanged();
  }
  assertCategoriesExist(ctx.db, input.categoryIds);
  // Strictly later than before, so two saves within one millisecond still tell apart
  const updatedAt = new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1));
  const foods = recipeFoodsForSave(ctx, input);
  const row = ctx.db.transaction((tx) => {
    const updated = tx
      .update(recipes)
      .set({ ...columnsOf(foods.recipe), updatedAt })
      .where(and(eq(recipes.id, id), eq(recipes.updatedAt, before.updatedAt)))
      .returning()
      .get();
    if (!updated) {
      throw recipeChanged();
    }
    setRecipeCategories(tx, id, input.categoryIds);
    foods.write(tx, id);
    return updated;
  });
  refreshSavedTitle(ctx.db, id, row.title, row.visibility);
  // A step that is gone takes its picture with it; an id from before ids were checked cannot have one
  const kept = new Set(stepIds(row));
  for (const stepId of stepIds(before).filter((stepId) => !kept.has(stepId) && isSafeId(stepId))) {
    await ctx.images.remove({ kind: "step", recipeId: id, stepId });
  }
  publishRecipeChanged(ctx, row, [before.visibility, row.visibility]);
  emitRecipeEvent(ctx, "recipe.updated", row);
  return toRecipe(ctx, viewer, row, foods.catalog);
}

/** Replaces the viewer's labels on a recipe they may label; returns the recipe as the viewer sees it */
export function setRecipeLabels(ctx: ServiceCtx, viewer: { id: string }, id: string, labelIds: string[]): Recipe {
  const row = readableRow(ctx, viewer, id);
  assertCanLabel(viewer, row, hasSaved(ctx.db, viewer.id, id));
  assertLabelsExist(ctx.db, labelIds);
  setUserRecipeLabels(ctx.db, viewer.id, id, labelIds);
  // Only the user's other devices care: nobody else sees these labels
  tellDevices(ctx, { userIds: [viewer.id] }, { resource: "recipe", id });
  return getRecipe(ctx, viewer, id);
}

/** Removes the recipe and its image files */
export async function deleteRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  const row = editableRow(ctx, viewer, id);
  ctx.db.transaction((tx) => {
    markSavedRecipesDeleted(tx, [id]);
    tx.delete(recipes).where(eq(recipes.id, id)).run();
  });
  closeReportsOfRecipe(ctx, id);
  await ctx.images.removeRecipeImages(id);
  publishRecipeChanged(ctx, row, [row.visibility], { deleted: true });
  emitRecipeEvent(ctx, "recipe.deleted", row);
}

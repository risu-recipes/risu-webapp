import type { ServiceCtx } from "../../../context";
import type { RecipeText } from "./offeredRecipes";
import { inArray } from "drizzle-orm";
import { chunksOf } from "../../../db/chunksOf";
import { peerRecipes, recipes } from "../../../db/schema";
import { recipeBatchSize } from "../../foods/recipeBatches";
import { refOf, splitRef } from "../../recipes/recipeRef";

/** Titles and ingredients, by `refOf` */
export function recipeTexts(ctx: ServiceCtx, refs: readonly string[]): Map<string, RecipeText> {
  const parts = refs.map(splitRef);
  const wanted = new Set(refs);
  const stored = chunksOf(parts.flatMap(({ peerKey, recipeId }) => (peerKey ? [] : [recipeId])), recipeBatchSize)
    .flatMap((ids) => ctx.db.select({ id: recipes.id, title: recipes.title, groups: recipes.ingredientCategories }).from(recipes).where(inArray(recipes.id, ids)).all())
    .map(({ id, title, groups }) => [id, { title, ingredients: groups.flatMap(({ ingredients }) => ingredients.map(({ name }) => name)) }] as const);
  const outside = chunksOf(parts.flatMap(({ peerKey, recipeId }) => (peerKey ? [recipeId] : [])), recipeBatchSize)
    .flatMap((ids) => ctx.db.select({ peerKey: peerRecipes.peerKey, entry: peerRecipes.entry }).from(peerRecipes).where(inArray(peerRecipes.recipeId, ids)).all())
    .map(({ peerKey, entry }) => [refOf(entry.id, peerKey), { title: entry.title, ingredients: entry.ingredients }] as const)
    .filter(([ref]) => wanted.has(ref));
  return new Map([...stored, ...outside]);
}

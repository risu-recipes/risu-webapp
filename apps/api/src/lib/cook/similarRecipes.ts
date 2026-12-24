import type { SimilarQuery, SimilarRecipes } from "@risu/shared/cook";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import type { ComparedRecipe } from "./similarity";
import { parseSimilarPicks } from "@risu/shared/cook";
import { defaultStaples, stapleCovers } from "@risu/shared/foods/pantry";
import { recipeCategories } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { countedFoodsOf } from "../foods/recipeFoods";
import { staplesOf } from "../foods/staples";
import { CodedHttpException } from "../http/errors";
import { assertCanBrowse } from "../instance/access";
import { summariesFor } from "../recipes/recipeView";
import { recipesInScope } from "./recipesInScope";
import { rankSimilar } from "./similarity";

function categoriesByRecipe(db: Db): Map<string, string[]> {
  const categories = new Map<string, string[]>();
  for (const { recipeId, categoryId } of db.select().from(recipeCategories).all()) {
    const list = categories.get(recipeId);
    if (list) list.push(categoryId);
    else categories.set(recipeId, [categoryId]);
  }
  return categories;
}

/**
 * The recipes most like the picked ones (see `rankSimilar`), with the foods they share. Picked recipes the viewer may
 * not read are left out as if they did not exist. Visitors compare public recipes, while the admin allows public content.
 */
export function similarRecipes(ctx: ServiceCtx, viewer: Viewer, query: SimilarQuery): SimilarRecipes {
  assertCanBrowse(ctx, viewer);
  if (!viewer && query.scope === "mine") {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  }
  const readable = summariesFor(ctx, viewer, parseSimilarPicks(query.recipes));
  const picked = parseSimilarPicks(query.recipes).filter((id) => readable.has(id));
  if (picked.length === 0) return { picked: [], matches: [] };

  // How telling a food is comes from every recipe in reach, so a recipe is as similar in one scope as in the other
  const rows = recipesInScope(ctx, viewer, "everyone");
  const listed = query.scope === "everyone" ? undefined : new Set(recipesInScope(ctx, viewer, query.scope).map((row) => row.id));
  const { parentOf } = getCatalog(ctx);
  const staples = viewer ? staplesOf(ctx, viewer.id).foodIds : defaultStaples;
  const foods = countedFoodsOf(ctx, rows.map((row) => row.id));
  const stapleFoods = new Set([...new Set([...foods.values()].flat())].filter((food) => stapleCovers(food, staples, parentOf)));
  const categories = categoriesByRecipe(ctx.db);
  const compared = rows.map(({ id, title, prepTime, cookingTime }): ComparedRecipe => ({
    id,
    title,
    foods: (foods.get(id) ?? []).filter((food) => !stapleFoods.has(food)),
    categoryIds: categories.get(id) ?? [],
    totalTime: prepTime + cookingTime,
  }));
  const found = rankSimilar(compared.filter(({ id }) => readable.has(id)), compared.filter(({ id }) => !readable.has(id)), parentOf, listed).slice(0, query.limit);
  const summaries = summariesFor(ctx, viewer, found.map(({ id }) => id));
  return {
    picked: picked.map((id) => readable.get(id)!),
    matches: found.flatMap(({ id, shares }) => {
      const recipe = summaries.get(id);
      return recipe ? [{ recipe, shares }] : [];
    }),
  };
}

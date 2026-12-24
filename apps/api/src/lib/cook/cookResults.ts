import type { CookMatch, CookQuery, CookResults, CookSuggestions } from "@risu/shared/cook";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import { maxCookMatches, maxMissing } from "@risu/shared/cook";
import { coveredBy, parseHaveFoods, stapleCovers } from "@risu/shared/foods/pantry";
import { and, eq, inArray, or } from "drizzle-orm";
import { recipeCategories, recipeFoods, recipes } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { countedFoodsOf, refreshRecipeFoods } from "../foods/recipeFoods";
import { staplesOf } from "../foods/staples";
import { readerFor } from "../recipes/permissions";
import { libraryWhere, publicWhere } from "../recipes/readerScopes";
import { summariesFor } from "../recipes/recipes";

/** How many of the foods your recipes use most are suggested */
export const suggestedFoodCount = 20;

/** The library, or with `everyone` every public recipe as well (owners that are banned left out, as on Discover) */
function scopeWhere(ctx: ServiceCtx, viewerId: string, scope: CookQuery["scope"]): SQL | undefined {
  const library = libraryWhere(ctx, viewerId);
  return scope === "mine" ? library : or(library, publicWhere(ctx.db));
}

interface Found {
  id: string;
  title: string;
  uses: string[];
  missing: string[];
}

const byUses = (a: Found, b: Found) => b.uses.length - a.uses.length || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/**
 * The recipes you can cook with the foods you have: those that use at least one of them and miss at most
 * `maxMissing` of their counted foods (see `isCountedLine`), grouped by how many are missing. A food you have
 * stands for a needed one when it is the same food or one is a kind of the other; the staples count as there (see
 * `stapleCovers`: never for a more specific kind).
 */
export function cookResults(ctx: ServiceCtx, viewer: { id: string }, query: CookQuery): CookResults {
  const catalog = getCatalog(ctx);
  const { parentOf } = catalog;
  const have = parseHaveFoods(query.foods).map(catalog.resolveId).filter((id) => catalog.byId.has(id));
  if (have.length === 0) return { ready: [], almost: [], twoMissing: [] };
  // Every food one of yours stands for, so the database only hands over recipes that use at least one
  const family = catalog.foods.filter((food) => coveredBy(food.id, have, parentOf)).map((food) => food.id);
  refreshRecipeFoods(ctx);
  const using = ctx.db.selectDistinct({ id: recipeFoods.recipeId }).from(recipeFoods).where(and(eq(recipeFoods.small, false), inArray(recipeFoods.foodId, family)));
  const inCategory = query.category ? inArray(recipes.id, ctx.db.select({ id: recipeCategories.recipeId }).from(recipeCategories).where(eq(recipeCategories.categoryId, query.category))) : undefined;
  const canRead = readerFor(ctx, viewer);
  const titles = new Map(
    ctx.db
      .select({ id: recipes.id, title: recipes.title, ownerId: recipes.ownerId, visibility: recipes.visibility })
      .from(recipes)
      .where(and(scopeWhere(ctx, viewer.id, query.scope), inArray(recipes.id, using), inCategory))
      .all()
      .filter((row) => canRead(row))
      .map((row) => [row.id, row.title])
  );
  const staples = staplesOf(ctx, viewer.id).foodIds;
  const groups: Found[][] = Array.from({ length: maxMissing + 1 }, () => []);
  for (const [id, foods] of countedFoodsOf(ctx, [...titles.keys()], true)) {
    const uses = foods.filter((food) => coveredBy(food, have, parentOf));
    const missing = foods.filter((food) => !uses.includes(food) && !stapleCovers(food, staples, parentOf));
    if (uses.length > 0 && missing.length <= maxMissing) groups[missing.length].push({ id, title: titles.get(id)!, uses, missing });
  }
  // Sorted and cut first, so only the recipes shown are built as summaries
  const kept = groups.map((group) => group.sort(byUses).slice(0, maxCookMatches));
  const summaries = summariesFor(ctx, viewer, kept.flat().map((found) => found.id));
  const [ready, almost, twoMissing] = kept.map((group) => group.flatMap(({ id, uses, missing }): CookMatch[] => {
    const recipe = summaries.get(id);
    return recipe ? [{ recipe, uses, missing }] : [];
  }));
  return { ready, almost, twoMissing };
}

/** The foods the recipes of your library use most, staples and water left out, for starting a search */
export function cookSuggestions(ctx: ServiceCtx, viewer: { id: string }): CookSuggestions {
  const catalog = getCatalog(ctx);
  // The same reader rules as the results: a banned member's recipes do not count
  const canRead = readerFor(ctx, viewer);
  const ids = ctx.db
    .select({ id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility })
    .from(recipes)
    .where(libraryWhere(ctx, viewer.id))
    .all()
    .filter((recipe) => canRead(recipe))
    .map((recipe) => recipe.id);
  const staples = staplesOf(ctx, viewer.id).foodIds;
  const counts = new Map<string, number>();
  for (const foods of countedFoodsOf(ctx, ids).values()) {
    for (const food of foods) counts.set(food, (counts.get(food) ?? 0) + 1);
  }
  const foodIds = [...counts]
    .filter(([food]) => catalog.byId.has(food) && !stapleCovers(food, staples, catalog.parentOf))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, suggestedFoodCount)
    .map(([food]) => food);
  return { foodIds };
}

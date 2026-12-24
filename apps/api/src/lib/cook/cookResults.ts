import type { CookMatch, CookQuery, CookResults, CookSuggestions } from "@risu/shared/cook";
import type { ServiceCtx } from "../../context";
import { fewMatches, foodGroupOf, foodGroups, maxCookMatches, maxMissing, maxWithClosest, suggestedPerGroup } from "@risu/shared/cook";
import { coveredBy, parseHaveFoods, stapleCovers } from "@risu/shared/foods/pantry";
import { and, eq, inArray } from "drizzle-orm";
import { recipeFoods, recipes } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { countedFoodsOf, refreshRecipeFoods } from "../foods/recipeFoods";
import { staplesOf } from "../foods/staples";
import { summariesFor } from "../recipes/recipeView";
import { recipesInScope } from "./recipesInScope";

interface Found {
  id: string;
  title: string;
  uses: string[];
  missing: string[];
}

const byUses = (a: Found, b: Found) => b.uses.length - a.uses.length || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/** The fewest missing first, then as in a group */
const byMissing = (a: Found, b: Found) => a.missing.length - b.missing.length || byUses(a, b);

/**
 * The recipes you can cook with the foods you have: those that use at least one of them and miss at most
 * `maxMissing` of their counted foods (see `isCountedLine`), grouped by how many are missing. A food you have
 * stands for a needed one when it is the same food or one is a kind of the other; the staples count as there (see
 * `stapleCovers`: never for a more specific kind). When there are few, the `closest` others are those that miss the fewest.
 */
export function cookResults(ctx: ServiceCtx, viewer: { id: string }, query: CookQuery): CookResults {
  const catalog = getCatalog(ctx);
  const { parentOf } = catalog;
  const have = parseHaveFoods(query.foods).map(catalog.resolveId).filter((id) => catalog.byId.has(id));
  if (have.length === 0) return { ready: [], almost: [], twoMissing: [], closest: [] };
  // Every food one of yours stands for, so the database only hands over recipes that use at least one
  const family = catalog.foods.filter((food) => coveredBy(food.id, have, parentOf)).map((food) => food.id);
  refreshRecipeFoods(ctx);
  const using = ctx.db.selectDistinct({ id: recipeFoods.recipeId }).from(recipeFoods).where(and(eq(recipeFoods.small, false), inArray(recipeFoods.foodId, family)));
  const titles = new Map(recipesInScope(ctx, viewer, query.scope, inArray(recipes.id, using)).map((row) => [row.id, row.title]));
  const staples = staplesOf(ctx, viewer.id).foodIds;
  const groups: Found[][] = Array.from({ length: maxMissing + 1 }, () => []);
  const others: Found[] = [];
  for (const [id, foods] of countedFoodsOf(ctx, [...titles.keys()], true)) {
    const uses = foods.filter((food) => coveredBy(food, have, parentOf));
    const missing = foods.filter((food) => !uses.includes(food) && !stapleCovers(food, staples, parentOf));
    if (uses.length > 0) (groups[missing.length] ?? others).push({ id, title: titles.get(id)!, uses, missing });
  }
  // Sorted and cut first, so only the recipes shown are built as summaries
  const matchCount = groups.reduce((sum, group) => sum + group.length, 0);
  const closestFound = matchCount < fewMatches ? others.sort(byMissing).slice(0, maxWithClosest - matchCount) : [];
  const kept = [...groups.map((group) => group.sort(byUses).slice(0, maxCookMatches)), closestFound];
  const summaries = summariesFor(ctx, viewer, kept.flat().map((found) => found.id));
  const [ready, almost, twoMissing, closest] = kept.map((group) => group.flatMap(({ id, uses, missing }): CookMatch[] => {
    const recipe = summaries.get(id);
    return recipe ? [{ recipe, uses, missing }] : [];
  }));
  return { ready, almost, twoMissing, closest };
}

/**
 * The foods to offer for a search: what the recipes of your library use most, staples and water left out. Foods of
 * everyone's recipes come after those, so someone with few recipes of their own has something to tap too.
 */
export function cookSuggestions(ctx: ServiceCtx, viewer: { id: string }): CookSuggestions {
  const catalog = getCatalog(ctx);
  const library = new Set(recipesInScope(ctx, viewer, "mine").map((recipe) => recipe.id));
  const inReach = recipesInScope(ctx, viewer, "everyone").map((recipe) => recipe.id);
  const staples = staplesOf(ctx, viewer.id).foodIds;
  const uses = new Map<string, { library: number; all: number }>();
  for (const [recipeId, foods] of countedFoodsOf(ctx, inReach)) {
    for (const food of foods) {
      const counts = uses.get(food) ?? { library: 0, all: 0 };
      counts.all += 1;
      if (library.has(recipeId)) counts.library += 1;
      uses.set(food, counts);
    }
  }
  const left = Object.fromEntries(foodGroups.map((group) => [group, suggestedPerGroup]));
  const foodIds = [...uses]
    .filter(([food]) => catalog.byId.has(food) && !stapleCovers(food, staples, catalog.parentOf))
    .sort(([foodA, a], [foodB, b]) => b.library - a.library || b.all - a.all || foodA.localeCompare(foodB))
    .map(([food]) => food)
    .filter((food) => left[foodGroupOf(catalog.byId.get(food)!, catalog.parentOf)]-- > 0);
  return { foodIds };
}

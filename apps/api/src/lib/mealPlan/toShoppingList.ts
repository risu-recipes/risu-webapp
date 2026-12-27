import type { AddedRecipe, PlanToListInput, PlanToListResult } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { maxMultiplier } from "@risu/shared/shopping";
import { readerFor } from "../permissions/reader";
import { recipeRowsById } from "../recipes/recipeRows";
import { addRecipes, buyableIngredients, countedEntryIds, getShoppingList } from "../shopping/shoppingList";
import { entryRowsIn } from "./entries";
import { planFor } from "./plans";

/**
 * A recipe planned in the range: the entries the list has not counted yet, and the servings of both kinds of
 * entry
 */
interface PlannedRecipe {
  recipe: RecipeRow;
  openIds: string[];
  openServings: number;
  countedServings: number;
}

/**
 * A requested number is the total for the whole range, so the servings of entries already counted on the list
 * come off it
 */
function servingsToAdd(planned: PlannedRecipe, wanted: number | undefined): number {
  if (wanted === undefined) {
    return planned.openServings;
  }
  // Rounds away float error
  return Math.max(0, Math.round((wanted - planned.countedServings) * 1e6) / 1e6);
}

/** One scaled group per recipe; groups remember counted entries, so overlaps add only new ones and keep ticks */
export function addRangeToShoppingList(ctx: ServiceCtx, userId: string, input: PlanToListInput): PlanToListResult {
  const plan = planFor(ctx, userId);
  const rows = entryRowsIn(ctx.db, plan, input.from, input.to);
  const found = recipeRowsById(ctx.db, rows.map((row) => row.recipeId));
  const overrides = new Map(input.servings.map((entry) => [entry.recipeId, entry.servings]));
  const counted = countedEntryIds(ctx, userId);
  const canRead = readerFor(ctx, { id: userId });
  const readable = (recipeId: string | null) => {
    const recipe = recipeId ? found.get(recipeId) : undefined;
    return recipe && canRead(recipe) ? recipe : undefined;
  };

  const planned = new Map<string, PlannedRecipe>();
  for (const row of rows) {
    const recipe = readable(row.recipeId);
    if (recipe) {
      const sofar = planned.get(recipe.id) ?? { recipe, openIds: [], openServings: 0, countedServings: 0 };
      const servings = row.servings ?? recipe.amountsTo.amount;
      const isCounted = counted.get(recipe.id)?.has(row.id) ?? false;
      planned.set(recipe.id, {
        recipe,
        openIds: isCounted ? sofar.openIds : [...sofar.openIds, row.id],
        openServings: sofar.openServings + (isCounted ? 0 : servings),
        countedServings: sofar.countedServings + (isCounted ? servings : 0),
      });
    }
  }

  const items = [...planned.values()].flatMap((entries) => {
    const { recipe, openIds } = entries;
    const servings = servingsToAdd(entries, overrides.get(recipe.id));
    // A recipe written without servings has nothing to scale: its amounts go on the list as written
    const scales = recipe.amountsTo.amount > 0;
    if (openIds.length === 0 && !(scales && servings > 0)) {
      return [];
    }
    // 0 if already covered: the group only records the entries
    const amountMultiplier = scales ? Math.min(maxMultiplier, servings / recipe.amountsTo.amount) : 1;
    return [{ recipe, servings, amountMultiplier, planEntryIds: openIds }];
  });
  const covered = new Set(items.filter((item) => item.amountMultiplier === 0).map((item) => item.recipe.id));

  const skipped: PlanToListResult["skipped"] = [];
  for (const row of rows) {
    const recipe = readable(row.recipeId);
    const reason = row.recipeId === null ? "manual" : !recipe ? "unavailable" : counted.get(recipe.id)?.has(row.id) || covered.has(recipe.id) ? "counted" : undefined;
    if (reason) {
      skipped.push({ entryId: row.id, date: row.date, title: row.title, reason });
    }
  }

  const list = items.length > 0 ? addRecipes(ctx, userId, items, { merge: true }) : getShoppingList(ctx, userId);
  const added: AddedRecipe[] = items
    .filter((item) => item.amountMultiplier > 0)
    .map(({ recipe, servings, amountMultiplier }) => ({
      recipeId: recipe.id,
      title: recipe.title,
      servings,
      amountMultiplier,
      ingredientCount: buyableIngredients(recipe).length,
    }));
  return { list, added, skipped };
}

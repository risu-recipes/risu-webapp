import type { AddedRecipe, PlanToListInput, PlanToListResult } from "@risu/shared/mealPlan";
import type { AppContext } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { maxMultiplier } from "@risu/shared/shopping";
import { inArray } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { readerFor } from "../recipes/permissions";
import { addRecipes, buyableIngredients, countedEntryIds, getShoppingList } from "../shopping/shoppingList";
import { entryRowsIn } from "./entries";
import { planFor } from "./plans";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "webhooks">;

/**
 * Puts the recipes planned in a date range on the plan owner's active shopping list. Each recipe becomes one
 * group scaled to its servings (the shopping list merges equal ingredients when it is shown); a recipe planned
 * twice counts twice, and one already on the list (from another range, say) gets these servings added to it.
 * The group remembers the entries it counted, so an overlapping range adds only the entries it has not seen
 * and leaves what was already bought ticked. Manual texts, recipes that are gone or not readable and entries
 * already counted are reported as skipped.
 */
export function addRangeToShoppingList(ctx: Ctx, userId: string, input: PlanToListInput): PlanToListResult {
  const plan = planFor(ctx, userId);
  const rows = entryRowsIn(ctx.db, plan, input.from, input.to);
  const recipeIds = [...new Set(rows.flatMap((row) => (row.recipeId ? [row.recipeId] : [])))];
  const found = new Map<string, RecipeRow>(recipeIds.length === 0 ? [] : ctx.db.select().from(recipes).where(inArray(recipes.id, recipeIds)).all().map((row) => [row.id, row]));
  const overrides = new Map(input.servings.map((entry) => [entry.recipeId, entry.servings]));

  const skipped: PlanToListResult["skipped"] = [];
  const totals = new Map<string, { servings: number; entryIds: string[] }>();
  const counted = countedEntryIds(ctx, userId);
  const canRead = readerFor(ctx, { id: userId });
  for (const row of rows) {
    const recipe = row.recipeId ? found.get(row.recipeId) : undefined;
    if (row.recipeId === null) {
      skipped.push({ entryId: row.id, date: row.date, title: row.title, reason: "manual" });
    } else if (!recipe || !canRead(recipe)) {
      skipped.push({ entryId: row.id, date: row.date, title: row.title, reason: "unavailable" });
    } else if (counted.get(recipe.id)?.has(row.id)) {
      skipped.push({ entryId: row.id, date: row.date, title: row.title, reason: "counted" });
    } else {
      const sofar = totals.get(recipe.id) ?? { servings: 0, entryIds: [] };
      totals.set(recipe.id, { servings: sofar.servings + (row.servings ?? recipe.amountsTo.amount), entryIds: [...sofar.entryIds, row.id] });
    }
  }

  const items = [...totals].map(([recipeId, { servings: total, entryIds }]) => {
    const recipe = found.get(recipeId) as RecipeRow;
    const servings = overrides.get(recipeId) ?? total;
    // A recipe written without servings has nothing to scale: its amounts go on the list as written
    const amountMultiplier = recipe.amountsTo.amount > 0 ? Math.min(maxMultiplier, servings / recipe.amountsTo.amount) : 1;
    return { recipe, servings, amountMultiplier, planEntryIds: entryIds };
  });
  const list = items.length > 0 ? addRecipes(ctx, userId, items, { merge: true }) : getShoppingList(ctx, userId);
  const added: AddedRecipe[] = items.map(({ recipe, servings, amountMultiplier }) => ({
    recipeId: recipe.id,
    title: recipe.title,
    servings,
    amountMultiplier,
    ingredientCount: buyableIngredients(recipe).length,
  }));
  return { list, added, skipped };
}

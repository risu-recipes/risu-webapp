import type { MealPlanSuggestions } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import type { FillUseUp } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { rankByUseUp } from "@risu/shared/foods/useUp";
import { maxSuggestions } from "@risu/shared/mealPlan";
import { and, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { mealPlanEntries, recipes } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { recipeBatchSize } from "../foods/recipeBatches";
import { countedFoodsOf } from "../foods/recipeFoods";
import { staplesOfOwner } from "../foods/staples";
import { readerFor } from "../recipes/permissions";
import { summariesFor } from "../recipes/recipes";
import { planFor, timezoneOf } from "./plans";
import { candidateIdsOf } from "./pool";

/**
 * What using up needs for a plan: its today, the counted foods of the given recipes, and the foods' keeping and
 * families. Reads outside of a transaction: the food rows may be built again first.
 */
export function useUpFor(ctx: ServiceCtx, plan: MealPlanRow, recipeIds: readonly string[], now = new Date()): FillUseUp {
  const catalog = getCatalog(ctx);
  const foods = countedFoodsOf(ctx, [...new Set(recipeIds)]);
  return {
    today: dateInZone(now, timezoneOf(ctx, plan)),
    foodsOf: (recipeId) => foods.get(recipeId) ?? [],
    foods: {
      keepsDaysOf: (foodId) => catalog.byId.get(foodId)?.keepsDays,
      parentOf: catalog.parentOf,
      staples: staplesOfOwner(ctx, plan),
    },
  };
}

/**
 * Recipes for a slot on `date` that use what is bought for the recipes planned from today up to the day before:
 * among the recipes the plan may pick that the viewer may read, the best `maxSuggestions` that share at least one fresh
 * food (see `rankByUseUp`), as summaries
 */
export function suggestionsFor(ctx: ServiceCtx, viewer: { id: string }, date: string, now = new Date()): MealPlanSuggestions {
  const plan = planFor(ctx, viewer.id);
  const today = dateInZone(now, timezoneOf(ctx, plan));
  if (date <= today) return { suggestions: [] };
  const upToDate = ctx.db
    .select({ date: mealPlanEntries.date, recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, plan.id), gte(mealPlanEntries.date, today), lte(mealPlanEntries.date, date), isNotNull(mealPlanEntries.recipeId)))
    .all()
    .flatMap((row) => (row.recipeId ? [{ date: row.date, recipeId: row.recipeId }] : []));
  const window = upToDate.filter((entry) => entry.date < date);
  // The other slots of the day: a recipe planned there is not suggested again
  const sameDay = upToDate.filter((entry) => entry.date === date).map((entry) => entry.recipeId);
  if (window.length === 0) return { suggestions: [] };
  // A household plan may pick recipes another member saved; only the ones the viewer may read are suggested
  const canRead = readerFor(ctx, viewer);
  const candidates = readableIds(ctx, candidateIdsOf(ctx, plan), canRead);
  const useUp = useUpFor(ctx, plan, [...candidates, ...window.map((entry) => entry.recipeId)], now);
  const ranked = rankByUseUp(
    candidates.map((id) => ({ id, foodIds: useUp.foodsOf(id) })),
    window.map((entry) => ({ ...entry, foodIds: useUp.foodsOf(entry.recipeId) })),
    date,
    useUp.foods,
    sameDay
  ).slice(0, maxSuggestions);
  const summaries = summariesFor(ctx, viewer, ranked.map((entry) => entry.candidate.id));
  return {
    suggestions: ranked.flatMap(({ candidate, shared, days, toBuy }) => {
      const recipe = summaries.get(candidate.id);
      return recipe ? [{ recipe, shared, days, toBuy }] : [];
    }),
  };
}

/** The ids the viewer may read, in their order */
function readableIds(ctx: ServiceCtx, ids: readonly string[], canRead: ReturnType<typeof readerFor>): string[] {
  const readable = new Set<string>();
  for (let start = 0; start < ids.length; start += recipeBatchSize) {
    const rows = ctx.db.select({ id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(inArray(recipes.id, ids.slice(start, start + recipeBatchSize))).all();
    for (const row of rows) {
      if (canRead(row)) readable.add(row.id);
    }
  }
  return ids.filter((id) => readable.has(id));
}

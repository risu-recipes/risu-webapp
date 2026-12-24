import type { MealPlanSuggestions } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import type { FillUseUp } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { maxSuggestions } from "@risu/shared/mealPlan";
import { getCatalog } from "../foods/catalog";
import { countedFoodsOf } from "../foods/recipeFoods";
import { staplesOfOwner } from "../foods/staples";
import { readerFor } from "../permissions/reader";
import { summariesFor } from "../recipes/recipeView";
import { plannedRecipesOf } from "./plannedRecipes";
import { planFor, timezoneOf } from "./plans";
import { candidateIdsOf, readableIds } from "./pool";
import { rankByUseUp } from "./useUpScore";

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
  const upToDate = plannedRecipesOf(ctx.db, plan.id, { from: today, to: date });
  const window = upToDate.filter((entry) => entry.date < date);
  // The other slots of the day: a recipe planned there is not suggested again
  const sameDay = upToDate.filter((entry) => entry.date === date).map((entry) => entry.recipeId);
  if (window.length === 0) return { suggestions: [] };
  // A household plan may pick recipes another member saved; only the ones the viewer may read are suggested
  const candidates = readableIds(ctx, candidateIdsOf(ctx, plan), [readerFor(ctx, viewer)]);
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

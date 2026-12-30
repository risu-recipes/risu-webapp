import type { MealPlanSuggestions } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import type { Candidate, FillUseUp, PlannedRecipe } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { maxSuggestions } from "@risu/shared/mealPlan";
import { summariesByRef } from "../communities/peerSummaries";
import { getCatalog } from "../foods/catalog";
import { countedFoodsOf } from "../foods/recipeFoods";
import { staplesOfOwner } from "../foods/staples";
import { readerFor } from "../permissions/reader";
import { isOutsideRef } from "../recipes/recipeRef";
import { originalOf } from "./planFill";
import { foodsOfCopies } from "./plannedCopies";
import { plannedRecipesOf } from "./plannedRecipes";
import { planFor, timezoneOf } from "./plans";
import { loadCandidates, needsInPlan, readableIds, rulesOf, wantsDiscover } from "./pool";
import { plannedWindow, rankByUseUp } from "./useUpScore";

/** Foods of the candidates and of what is planned from today on. Reads outside a transaction: the food rows may be built again first */
export function useUpFor(ctx: ServiceCtx, plan: MealPlanRow, candidates: readonly Pick<Candidate, "id" | "foods">[], planned: readonly PlannedRecipe[], now = new Date()): FillUseUp {
  const today = dateInZone(now, timezoneOf(ctx, plan));
  const catalog = getCatalog(ctx);
  const upcoming = planned.filter(({ date }) => date >= today).map(({ recipeId }) => recipeId);
  const stored = countedFoodsOf(ctx, [...new Set([...candidates.map(({ id }) => id), ...upcoming])].filter((ref) => !isOutsideRef(ref)));
  const copies = foodsOfCopies(ctx, plan.id, upcoming);
  const outside = new Map(candidates.flatMap(({ id, foods }) => (foods ? [[id, foods] as const] : [])));
  return {
    today,
    foodsOf: (ref) => stored.get(ref) ?? copies.get(ref)?.foods ?? outside.get(ref) ?? [],
    foods: {
      keepsDaysOf: (foodId) => catalog.byId.get(foodId)?.keepsDays,
      parentOf: catalog.parentOf,
      staples: staplesOfOwner(ctx, plan),
    },
  };
}

/** The best of the pool by `rankByUseUp`. A copy and its original elsewhere count as one recipe */
export function rankPool(pool: readonly Candidate[], { planned, date, useUp }: { planned: readonly PlannedRecipe[]; date: string; useUp: FillUseUp }) {
  return rankByUseUp(
    pool.map((candidate) => ({ id: originalOf(candidate), foodIds: useUp.foodsOf(candidate.id), candidate })),
    plannedWindow(planned, useUp.today, date).map((entry) => ({ date: entry.date, recipeId: entry.original ?? entry.recipeId, foodIds: useUp.foodsOf(entry.recipeId) })),
    date,
    useUp.foods,
    planned.filter((entry) => entry.date === date).map((entry) => entry.original ?? entry.recipeId)
  ).map(({ candidate: { candidate }, shared, days, toBuy }) => ({ id: candidate.id, shared, days, toBuy }));
}

/** Best recipes sharing a fresh food with what is bought from today up to the day before `date` */
export function suggestionsFor(ctx: ServiceCtx, viewer: { id: string }, date: string, now = new Date()): MealPlanSuggestions {
  const plan = planFor(ctx, viewer.id);
  const today = dateInZone(now, timezoneOf(ctx, plan));
  if (date <= today) return { suggestions: [] };
  const planned = plannedRecipesOf(ctx.db, plan.id, { from: today, to: date });
  if (planned.every((entry) => entry.date === date)) return { suggestions: [] };
  const leftOut = contentsLeftOut(needsInPlan(ctx.db, plan));
  const suiting = loadCandidates(ctx, plan, { withDiscover: wantsDiscover(rulesOf(ctx, plan.id)) }).filter(({ contents }) => !leftOut.some((content) => contents.has(content)));
  // A household plan may pick others' recipes; suggest only ones the viewer may read
  const readable = new Set(readableIds(ctx, suiting.map(({ id }) => id), [readerFor(ctx, viewer)]));
  const candidates = suiting.filter(({ id }) => readable.has(id));
  const useUp = useUpFor(ctx, plan, candidates, planned, now);
  const ranked = rankPool(candidates, { planned, date, useUp }).slice(0, maxSuggestions);
  const summaries = summariesByRef(ctx, viewer, ranked.map(({ id }) => id));
  return {
    suggestions: ranked.flatMap(({ id, ...useUpFacts }) => {
      const recipe = summaries.get(id);
      return recipe ? [{ recipe, ...useUpFacts }] : [];
    }),
  };
}

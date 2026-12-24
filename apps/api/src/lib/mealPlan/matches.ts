import type { MatchesQuery, MealPlanMatches } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import type { Candidate, PlannedRecipe } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { plannedWindow, rankByUseUp } from "@risu/shared/foods/useUp";
import { and, eq, isNotNull } from "drizzle-orm";
import { mealPlanEntries } from "../../db/schema";
import { readerFor } from "../recipes/permissions";
import { summariesFor } from "../recipes/recipes";
import { longestUnusedFirst, slotPool } from "./planFill";
import { assertSlot, memberIdsOf, planFor, timezoneOf } from "./plans";
import { fillRulesOf, loadCandidates, readableIds } from "./pool";
import { useUpFor } from "./useUp";

type UseUpFacts = NonNullable<MealPlanMatches["matches"][number]["useUp"]>;

/**
 * The recipes the plan's rules allow for one slot of a day: the pool the fill picks from (see `slotPool`), without the
 * recipe the slot holds, and in a household only those every member may read, as only they can be planned. With "Use up
 * ingredients" on, those that share fresh foods with the days before come first, best first as in `suggestionsFor`; the
 * others follow with the ones cooked or planned longest ago first.
 */
export function matchesFor(ctx: ServiceCtx, viewer: { id: string }, { date, slotId, limit }: MatchesQuery, now = new Date()): MealPlanMatches {
  const plan = planFor(ctx, viewer.id);
  assertSlot(ctx.db, plan.id, slotId);
  const rules = fillRulesOf(ctx, plan.id);
  const entries = ctx.db
    .select({ date: mealPlanEntries.date, slotId: mealPlanEntries.slotId, recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, plan.id), isNotNull(mealPlanEntries.recipeId)))
    .all()
    .map((row) => ({ ...row, recipeId: row.recipeId as string }));
  const isSlot = (entry: { date: string; slotId: string }) => entry.date === date && entry.slotId === slotId;
  const planned = entries.filter((entry) => !isSlot(entry));
  const allowed = slotPool({ rules, slotId, date, candidates: loadCandidates(ctx, plan), planned, exclude: entries.find(isSlot)?.recipeId }).map((entry) => entry.candidate);
  const readable = new Set(readableIds(ctx, allowed.map((candidate) => candidate.id), memberIdsOf(ctx.db, plan).map((id) => readerFor(ctx, { id }))));
  const pool = allowed.filter((candidate) => readable.has(candidate.id));
  const useUp = plan.useUpIngredients ? useUpFactsOf(ctx, plan, pool, date, planned, now) : new Map<string, UseUpFacts>();
  const others = pool.filter((candidate) => !useUp.has(candidate.id));
  const ordered = [...useUp.keys(), ...longestUnusedFirst(others, planned, `${date}|${slotId}`).map((candidate) => candidate.id)];
  const shown = ordered.slice(0, limit);
  const summaries = summariesFor(ctx, viewer, shown);
  return {
    total: ordered.length,
    matches: shown.flatMap((id) => {
      const recipe = summaries.get(id);
      return recipe ? [{ recipe, useUp: useUp.get(id) ?? null }] : [];
    }),
  };
}

/** What the recipes of the pool use up of the days before `date`, best first; only those that share something */
function useUpFactsOf(ctx: ServiceCtx, plan: MealPlanRow, pool: readonly Candidate[], date: string, planned: readonly PlannedRecipe[], now: Date): Map<string, UseUpFacts> {
  const window = plannedWindow(planned, dateInZone(now, timezoneOf(ctx, plan)), date);
  if (window.length === 0) return new Map();
  const { foodsOf, foods } = useUpFor(ctx, plan, [...pool.map((candidate) => candidate.id), ...window.map((entry) => entry.recipeId)], now);
  const ranked = rankByUseUp(
    pool.map(({ id }) => ({ id, foodIds: foodsOf(id) })),
    window.map((entry) => ({ ...entry, foodIds: foodsOf(entry.recipeId) })),
    date,
    foods,
    planned.filter((entry) => entry.date === date).map((entry) => entry.recipeId)
  );
  return new Map(ranked.map(({ candidate, shared, days, toBuy }) => [candidate.id, { shared, days, toBuy }]));
}

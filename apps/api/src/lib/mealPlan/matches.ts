import type { MatchesQuery, MealPlanMatches } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import { summariesByRef } from "../communities/peerSummaries";
import { memberIdsOfOwner } from "../households/activeOwner";
import { readerFor } from "../permissions/reader";
import { longestUnusedFirst, rulesFor, slotPool } from "./planFill";
import { plannedRecipesOf } from "./plannedRecipes";
import { assertSlot, planFor } from "./plans";
import { fillRulesOf, loadCandidates, readableIds, wantsDiscover } from "./pool";
import { rankPool, useUpFor } from "./useUp";

/**
 * The recipes the fill could pick for the slot (see `slotPool`), without the one it holds and only those every
 * member may read. Those that use up fresh foods come first, then the ones unused for longest
 */
export function matchesFor(ctx: ServiceCtx, viewer: { id: string }, { date, slotId, limit }: MatchesQuery, now = new Date()): MealPlanMatches {
  const plan = planFor(ctx, viewer.id);
  assertSlot(ctx.db, plan.id, slotId);
  const rules = fillRulesOf(ctx, plan);
  const entries = plannedRecipesOf(ctx.db, plan.id);
  const isSlot = (entry: { date: string; slotId: string }) => entry.date === date && entry.slotId === slotId;
  const planned = entries.filter((entry) => !isSlot(entry));
  const allowed = slotPool({ rules, slotId, date, candidates: loadCandidates(ctx, plan, { withDiscover: wantsDiscover(rulesFor(rules, slotId, date)) }), planned, exclude: entries.find(isSlot)?.recipeId }).map((entry) => entry.candidate);
  const readable = new Set(readableIds(ctx, allowed.map((candidate) => candidate.id), memberIdsOfOwner(ctx.db, plan).map((id) => readerFor(ctx, { id }))));
  const pool = allowed.filter((candidate) => readable.has(candidate.id));
  // Only recipes sharing something, best first
  const ranked = plan.useUpIngredients ? rankPool(pool, { planned, date, useUp: useUpFor(ctx, plan, pool, planned, now) }) : [];
  const useUp = new Map(ranked.map(({ id, ...facts }) => [id, facts]));
  const others = pool.filter((candidate) => !useUp.has(candidate.id));
  const ordered = [...useUp.keys(), ...longestUnusedFirst(others, planned, `${date}|${slotId}`).map((candidate) => candidate.id)];
  const shown = ordered.slice(0, limit);
  const summaries = summariesByRef(ctx, viewer, shown);
  return {
    total: ordered.length,
    matches: shown.flatMap((id) => {
      const recipe = summaries.get(id);
      return recipe ? [{ recipe, useUp: useUp.get(id) ?? null }] : [];
    }),
  };
}

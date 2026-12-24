import type { FillInput, MealPlanFillResult } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import type { Candidate, FillUseUp } from "./planFill";
import { addDays, dateInZone, datesBetween } from "@risu/shared/calendarDate";
import { and, between, eq, inArray, or } from "drizzle-orm";
import { mealPlanEntries, mealPlans, recipes } from "../../db/schema";
import { activeOwnerOf } from "../households/activeOwner";
import { getPlanView } from "./entries";
import { markPlanChanged } from "./planEvents";
import { planFill, takenKey } from "./planFill";
import { planFor, slotsOf, timezoneOf, toPlanInfo } from "./plans";
import { fillRulesOf, loadCandidates } from "./pool";
import { useUpFor } from "./useUp";

/** How far around a fill the plan is read for the no-repeat filter; the longest no-repeat setting is a year */
const repeatWindowDays = 366;

/**
 * Fills the free slots of `from` to `to` (both included) from the plan's rules. Manual entries and earlier fills are
 * left alone, so running it again changes nothing. A slot someone emptied stays empty in the daily fill, and is free
 * again when a person asks for the fill (`isAskedFor`). `regenerate` also frees the slots rules filled; manual
 * entries and rule picks someone edited or moved stay. Returns how many entries were created.
 */
export function fillRange(ctx: ServiceCtx, plan: MealPlanRow, from: string, to: string, options: { isAskedFor?: boolean; regenerate?: boolean; random?: () => number; now?: Date } = {}): number {
  const { db } = ctx;
  const slotIds = slotsOf(db, plan.id).map((slot) => slot.id);
  const rules = fillRulesOf(ctx, plan.id);
  const candidates = loadCandidates(ctx, plan);
  const useUp = plan.useUpIngredients ? useUpForFill(ctx, plan, candidates, to, options.now) : undefined;
  const inRange = and(eq(mealPlanEntries.planId, plan.id), between(mealPlanEntries.date, from, to));
  const { created, freed } = db.transaction((tx) => {
    let freedCount = 0;
    if (options.isAskedFor) {
      const untouchedPick = options.regenerate ? and(eq(mealPlanEntries.sourceType, "rule"), eq(mealPlanEntries.touched, false)) : undefined;
      freedCount = tx.delete(mealPlanEntries).where(and(inRange, or(eq(mealPlanEntries.cleared, true), untouchedPick))).returning({ id: mealPlanEntries.id }).all().length;
    }
    const taken = new Set(tx.select({ date: mealPlanEntries.date, slotId: mealPlanEntries.slotId }).from(mealPlanEntries).where(inRange).all().map((row) => takenKey(row.date, row.slotId)));
    const planned = tx
      .select({ date: mealPlanEntries.date, recipeId: mealPlanEntries.recipeId })
      .from(mealPlanEntries)
      .where(and(eq(mealPlanEntries.planId, plan.id), between(mealPlanEntries.date, addDays(from, -repeatWindowDays), addDays(to, repeatWindowDays))))
      .all()
      .flatMap((row) => (row.recipeId ? [{ date: row.date, recipeId: row.recipeId }] : []));
    const placements = planFill({ dates: datesBetween(from, to), slotIds, rules, taken, planned, candidates, random: options.random ?? Math.random, useUp });
    if (placements.length > 0) {
      const titles = new Map(tx.select({ id: recipes.id, title: recipes.title }).from(recipes).where(inArray(recipes.id, [...new Set(placements.map((placement) => placement.recipeId))])).all().map((row) => [row.id, row.title]));
      tx.insert(mealPlanEntries)
        .values(placements.map((placement) => ({ planId: plan.id, date: placement.date, slotId: placement.slotId, recipeId: placement.recipeId, title: titles.get(placement.recipeId) ?? "", sourceType: "rule" as const, ruleId: placement.ruleId, ruleName: placement.ruleName })))
        .run();
    }
    return { created: placements.length, freed: freedCount };
  });
  if (created > 0 || freed > 0) {
    markPlanChanged(ctx, plan);
  }
  return created;
}

/** Using up for a fill up to `to`: the foods of the candidates and of what is planned from today on */
function useUpForFill(ctx: ServiceCtx, plan: MealPlanRow, candidates: readonly Candidate[], to: string, now = new Date()): FillUseUp {
  const today = dateInZone(now, timezoneOf(ctx, plan));
  const planned = ctx.db
    .select({ recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, plan.id), between(mealPlanEntries.date, today, to)))
    .all()
    .flatMap((row) => (row.recipeId ? [row.recipeId] : []));
  return useUpFor(ctx, plan, [...candidates.map((candidate) => candidate.id), ...planned], now);
}

/** Today and the days after it, as many as the plan looks ahead */
export function defaultFillRange(ctx: ServiceCtx, plan: MealPlanRow, now = new Date()): { from: string; to: string } {
  const from = dateInZone(now, timezoneOf(ctx, plan));
  return { from, to: addDays(from, plan.fillDays - 1) };
}

/**
 * The daily job: for every plan whose local day has not been filled yet, fills the next `fillDays` days. The day
 * is the plan's own (household or user time zone), so each plan is filled shortly after its midnight, however
 * often this runs. A user's own plan is skipped while they are in a household. Returns the plans it filled.
 */
export function runDailyFill(ctx: ServiceCtx, now = new Date(), random?: () => number): number {
  let filled = 0;
  for (const plan of ctx.db.select().from(mealPlans).all()) {
    if (plan.ownerType === "user" && activeOwnerOf(ctx.db, plan.ownerId).ownerType === "household") {
      continue;
    }
    try {
      const range = defaultFillRange(ctx, plan, now);
      if (plan.lastFilledOn === range.from) {
        continue;
      }
      fillRange(ctx, plan, range.from, range.to, { random, now });
      ctx.db.update(mealPlans).set({ lastFilledOn: range.from }).where(eq(mealPlans.id, plan.id)).run();
      filled += 1;
    } catch (error) {
      ctx.log.error("meal_plan", "Daily meal plan fill failed for a plan", { planId: plan.id, ownerType: plan.ownerType, error });
    }
  }
  return filled;
}

/** Runs the daily fill now and then every `intervalMs`; returns the function that stops it */
export function startDailyFill(ctx: ServiceCtx, intervalMs = 60 * 60 * 1000): () => void {
  const run = () => {
    const started = Date.now();
    try {
      const filled = runDailyFill(ctx);
      // It runs every hour and usually has nothing to do, which is only worth a line at debug
      ctx.log.log(filled > 0 ? "info" : "debug", "meal_plan", "Daily meal plan fill done", { filled, durationMs: Date.now() - started });
    } catch (error) {
      ctx.log.error("meal_plan", "Daily meal plan fill failed", { error });
    }
  };
  run();
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}

/** What `POST /meal-plan/fill` and the MCP tool do: fill the given range (default: today and the next days) and return it with the plan */
export function fillPlan(ctx: ServiceCtx, userId: string, input: FillInput): MealPlanFillResult {
  const plan = planFor(ctx, userId);
  const { from, to } = input.from !== undefined && input.to !== undefined ? { from: input.from, to: input.to } : defaultFillRange(ctx, plan);
  const filled = fillRange(ctx, plan, from, to, { isAskedFor: true, regenerate: input.regenerate });
  return { ...getPlanView(ctx, userId, from, to), plan: toPlanInfo(ctx, planFor(ctx, userId)), filled };
}

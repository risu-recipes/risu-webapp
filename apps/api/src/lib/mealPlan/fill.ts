import type { FillInput, MealPlanFillResult } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import { addDays, dateInZone, datesBetween } from "@risu/shared/calendarDate";
import { and, between, eq, or } from "drizzle-orm";
import { mealPlanEntries, mealPlans } from "../../db/schema";
import { activeOwnerOf } from "../households/activeOwner";
import { every } from "../jobs/every";
import { choosePlacements, entryValuesOf } from "./choosePlacements";
import { getPlanView } from "./entries";
import { markPlanChanged } from "./planEvents";
import { takenKey } from "./planFill";
import { plannedRecipesOf } from "./plannedRecipes";
import { planFor, slotsOf, timezoneOf, toPlanInfo } from "./plans";
import { fillRulesOf, loadCandidates, wantsDiscover } from "./pool";
import { useUpFor } from "./useUp";

/** For the no-repeat filter (max setting one year) */
export const repeatWindowDays = 366;

interface FillOptions {
  /** Slots someone emptied stay empty unless a person asked for the fill */
  isAskedFor?: boolean;
  /** Also refills rule picks nobody edited or moved */
  regenerate?: boolean;
  random?: () => number;
  now?: Date;
}

/** Running it again changes nothing. Returns how many slots it filled */
export async function fillRange(ctx: ServiceCtx, plan: MealPlanRow, from: string, to: string, { isAskedFor = false, regenerate = false, random = Math.random, now }: FillOptions = {}): Promise<number> {
  const { db } = ctx;
  const rules = fillRulesOf(ctx, plan);
  const candidates = loadCandidates(ctx, plan, { withDiscover: wantsDiscover(rules) });
  const inRange = and(eq(mealPlanEntries.planId, plan.id), between(mealPlanEntries.date, from, to));
  const untouchedPick = regenerate ? and(eq(mealPlanEntries.sourceType, "rule"), eq(mealPlanEntries.touched, false)) : undefined;
  const freed = isAskedFor ? db.select({ id: mealPlanEntries.id, updatedAt: mealPlanEntries.updatedAt }).from(mealPlanEntries).where(and(inRange, or(eq(mealPlanEntries.cleared, true), untouchedPick))).all() : [];
  const freedIds = new Set(freed.map(({ id }) => id));
  const taken = db.select({ id: mealPlanEntries.id, date: mealPlanEntries.date, slotId: mealPlanEntries.slotId }).from(mealPlanEntries).where(inRange).all().filter(({ id }) => !freedIds.has(id));
  const planned = plannedRecipesOf(db, plan.id, { from: addDays(from, -repeatWindowDays), to: addDays(to, repeatWindowDays) }).filter(({ entryId }) => !freedIds.has(entryId));
  const chosen = await choosePlacements(ctx, {
    dates: datesBetween(from, to),
    slotIds: slotsOf(db, plan.id).map((slot) => slot.id),
    rules,
    taken: new Set(taken.map((row) => takenKey(row.date, row.slotId))),
    planned,
    candidates,
    random,
    useUp: plan.useUpIngredients ? useUpFor(ctx, plan, candidates, planned, now) : undefined,
  });
  // Other servers were asked in between: what somebody changed since then stays
  const created = db.transaction((tx) => {
    for (const { id, updatedAt } of freed) tx.delete(mealPlanEntries).where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.updatedAt, updatedAt))).run();
    const slotIds = new Set(slotsOf(tx, plan.id).map((slot) => slot.id));
    const values = entryValuesOf(tx, plan.id, chosen).filter(({ slotId }) => slotIds.has(slotId));
    return values.length === 0 ? 0 : tx.insert(mealPlanEntries).values(values).onConflictDoNothing().returning({ id: mealPlanEntries.id }).all().length;
  });
  // Also when somebody took the slots meanwhile: that leaves copies no meal uses
  if (chosen.length > 0 || freed.length > 0) {
    markPlanChanged(ctx, plan);
  }
  return created;
}

export function defaultFillRange(ctx: ServiceCtx, plan: MealPlanRow, now = new Date()): { from: string; to: string } {
  const from = dateInZone(now, timezoneOf(ctx, plan));
  return { from, to: addDays(from, plan.fillDays - 1) };
}

/** Fills each plan once per local day in its time zone; skips personal plans of household members */
export async function runDailyFill(ctx: ServiceCtx, now = new Date(), random?: () => number): Promise<number> {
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
      await fillRange(ctx, plan, range.from, range.to, { random, now });
      ctx.db.update(mealPlans).set({ lastFilledOn: range.from }).where(eq(mealPlans.id, plan.id)).run();
      filled += 1;
    } catch (error) {
      ctx.log.error("meal_plan", "Daily meal plan fill failed for a plan", { planId: plan.id, ownerType: plan.ownerType, error });
    }
  }
  return filled;
}

/** Returns the stop function */
export function startDailyFill(ctx: ServiceCtx, intervalMs = 60 * 60 * 1000): () => void {
  const run = async () => {
    const started = Date.now();
    const filled = await runDailyFill(ctx);
    // Runs every hour and usually fills nothing, which is only worth a line at debug
    ctx.log.log(filled > 0 ? "info" : "debug", "meal_plan", "Daily meal plan fill done", { filled, durationMs: Date.now() - started });
  };
  return every(ctx.log, { name: "Daily meal plan fill", area: "meal_plan", intervalMs, run });
}

/** For `POST /meal-plan/fill` and MCP; default today and the next days */
export async function fillPlan(ctx: ServiceCtx, userId: string, input: FillInput): Promise<MealPlanFillResult> {
  const plan = planFor(ctx, userId);
  const { from, to } = input.from !== undefined && input.to !== undefined ? { from: input.from, to: input.to } : defaultFillRange(ctx, plan);
  const filled = await fillRange(ctx, plan, from, to, { isAskedFor: true, regenerate: input.regenerate });
  return { ...getPlanView(ctx, userId, from, to), plan: toPlanInfo(ctx, planFor(ctx, userId)), filled };
}

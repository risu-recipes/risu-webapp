import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { MealPlanRule, RuleFilters, RuleInput } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { Writer } from "../../db/connection";
import type { MealPlanRow, MealPlanRuleRow } from "../../db/schema";
import type { OwnerRow } from "../users/owners";
import type { Candidate } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { maxRules } from "@risu/shared/mealPlan";
import { shownName } from "@risu/shared/user";
import { and, eq, sql } from "drizzle-orm";
import { mealPlanRules, mealPlans } from "../../db/schema";
import { ownedBy } from "../households/activeOwner";
import { CodedHttpException } from "../http/errors";
import { ownersById } from "../users/owners";
import { markPlanChanged } from "./planEvents";
import { matchesRule } from "./planFill";
import { planFor, slotsOf, timezoneOf } from "./plans";
import { existingIds, healthOf, loadCandidates, needsInPlan, rulesOf, toFillRule, wantsDiscover } from "./pool";

function toRule(row: MealPlanRuleRow, existing: ReturnType<typeof existingIds>, needs: DietaryNeeds[], candidates: Candidate[], today: string, creators: Map<string, OwnerRow>): MealPlanRule {
  const health = healthOf(row, existing);
  const fill = toFillRule(row, existing, needs);
  const creator = row.createdBy ? creators.get(row.createdBy) : undefined;
  const { planId: _planId, position: _position, createdAt: _createdAt, ...fields } = row;
  return { ...fields, createdByName: creator ? shownName(creator) : null, matchCount: candidates.filter((candidate) => matchesRule({ ...fill, noRepeatDays: null }, candidate, today)).length, broken: health.broken };
}

function view(ctx: ServiceCtx, plan: MealPlanRow, rows: MealPlanRuleRow[]): MealPlanRule[] {
  const existing = existingIds(ctx.db);
  const candidates = loadCandidates(ctx, plan, { withDiscover: wantsDiscover(rows) });
  const today = dateInZone(new Date(), timezoneOf(ctx, plan));
  const creators = ownersById(ctx.db, rows.map((row) => row.createdBy));
  const needs = needsInPlan(ctx.db, plan);
  return rows.map((row) => toRule(row, existing, needs, candidates, today, creators));
}

export function listRules(ctx: ServiceCtx, userId: string): MealPlanRule[] {
  const plan = planFor(ctx, userId);
  return view(ctx, plan, rulesOf(ctx, plan.id));
}

/** Throws 400 unless the slots are the plan's and the categories and label exist */
function assertValid(ctx: ServiceCtx, plan: MealPlanRow, input: RuleFilters): void {
  const slotIds = new Set(slotsOf(ctx.db, plan.id).map((slot) => slot.id));
  const existing = existingIds(ctx.db);
  if (input.slotIds.some((id) => !slotIds.has(id))) {
    throw new CodedHttpException(400, "validation_failed", "Unknown slot");
  }
  if (input.categoryIds.some((id) => !existing.categories.has(id))) {
    throw new CodedHttpException(400, "validation_failed", "Unknown category");
  }
  if (input.labelId && !existing.labels.has(input.labelId)) {
    throw new CodedHttpException(400, "validation_failed", "Unknown label");
  }
}

function findRule(ctx: ServiceCtx, plan: MealPlanRow, id: string): MealPlanRuleRow {
  const row = ctx.db.select().from(mealPlanRules).where(and(eq(mealPlanRules.id, id), eq(mealPlanRules.planId, plan.id))).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Rule not found");
  }
  return row;
}

export function createRule(ctx: ServiceCtx, userId: string, input: RuleInput): MealPlanRule {
  const plan = planFor(ctx, userId);
  assertValid(ctx, plan, input);
  if (rulesOf(ctx, plan.id).length >= maxRules) {
    throw new CodedHttpException(409, "conflict", `A plan holds at most ${maxRules} rules`);
  }
  const position = (ctx.db.select({ max: sql<number | null>`max(${mealPlanRules.position})` }).from(mealPlanRules).where(eq(mealPlanRules.planId, plan.id)).get()?.max ?? -1) + 1;
  const row = ctx.db.insert(mealPlanRules).values({ ...input, planId: plan.id, createdBy: userId, position }).returning().get();
  markPlanChanged(ctx, plan);
  return view(ctx, plan, [row])[0];
}

/** "mine" stays with the rule's creator */
export function replaceRule(ctx: ServiceCtx, userId: string, id: string, input: RuleInput): MealPlanRule {
  const plan = planFor(ctx, userId);
  findRule(ctx, plan, id);
  assertValid(ctx, plan, input);
  const row = ctx.db.update(mealPlanRules).set(input).where(eq(mealPlanRules.id, id)).returning().get();
  markPlanChanged(ctx, plan);
  return view(ctx, plan, [row])[0];
}

export function deleteRule(ctx: ServiceCtx, userId: string, id: string): void {
  const plan = planFor(ctx, userId);
  findRule(ctx, plan, id);
  ctx.db.delete(mealPlanRules).where(eq(mealPlanRules.id, id)).run();
  markPlanChanged(ctx, plan);
}

/** "mine" counts the creator's labels, as the fill does (the viewer for new rules) */
export function previewRule(ctx: ServiceCtx, userId: string, input: RuleFilters): { matchCount: number } {
  const plan = planFor(ctx, userId);
  assertValid(ctx, plan, input);
  const { ruleId, ...filters } = input;
  const createdBy = ruleId ? findRule(ctx, plan, ruleId).createdBy : userId;
  const fill = toFillRule({ ...filters, id: "preview", planId: plan.id, createdBy, position: 0, createdAt: new Date() }, existingIds(ctx.db), needsInPlan(ctx.db, plan));
  const today = dateInZone(new Date(), timezoneOf(ctx, plan));
  return { matchCount: loadCandidates(ctx, plan, { withDiscover: input.includeDiscover }).filter((candidate) => matchesRule({ ...fill, noRepeatDays: null }, candidate, today)).length };
}

/** The "only mine" rules of a member who left count anyone's labels from then on */
export function releaseRulesOf(tx: Writer, householdId: string, userId: string): void {
  const plan = tx.select({ id: mealPlans.id }).from(mealPlans).where(ownedBy(mealPlans, { ownerType: "household", ownerId: householdId })).get();
  if (plan) {
    tx.update(mealPlanRules).set({ labelScope: "household" }).where(and(eq(mealPlanRules.planId, plan.id), eq(mealPlanRules.createdBy, userId), eq(mealPlanRules.labelScope, "mine"))).run();
  }
}

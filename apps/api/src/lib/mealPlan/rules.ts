import type { MealPlanRule, RuleFilters, RuleInput } from "@risu/shared/mealPlan";
import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import type { MealPlanRow, MealPlanRuleRow } from "../../db/schema";
import type { Candidate } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { maxRules } from "@risu/shared/mealPlan";
import { and, eq, inArray, sql } from "drizzle-orm";
import { mealPlanRules, mealPlans, user as userTable } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { markPlanChanged } from "./planEvents";
import { matchesRule } from "./planFill";
import { planFor, slotsOf, timezoneOf } from "./plans";
import { existingIds, healthOf, loadCandidates, rulesOf, toFillRule } from "./pool";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "webhooks" | "log">;

function toRule(row: MealPlanRuleRow, existing: ReturnType<typeof existingIds>, candidates: Candidate[], today: string, creators: Map<string, string>): MealPlanRule {
  const health = healthOf(row, existing);
  const fill = toFillRule(row, existing);
  const { planId: _planId, position: _position, createdAt: _createdAt, ...fields } = row;
  return { ...fields, createdByName: (row.createdBy && creators.get(row.createdBy)) || null, matchCount: candidates.filter((candidate) => matchesRule({ ...fill, noRepeatDays: null }, candidate, today, [])).length, broken: health.broken };
}

function view(ctx: Ctx, plan: MealPlanRow, rows: MealPlanRuleRow[]): MealPlanRule[] {
  const existing = existingIds(ctx.db);
  const candidates = loadCandidates(ctx, plan);
  const today = dateInZone(new Date(), timezoneOf(ctx, plan));
  const creatorIds = [...new Set(rows.flatMap((row) => (row.createdBy ? [row.createdBy] : [])))];
  const creators = new Map(creatorIds.length === 0 ? [] : ctx.db.select({ id: userTable.id, name: userTable.name, displayName: userTable.displayName }).from(userTable).where(inArray(userTable.id, creatorIds)).all().map((person) => [person.id, person.displayName || person.name]));
  return rows.map((row) => toRule(row, existing, candidates, today, creators));
}

export function listRules(ctx: Ctx, userId: string): MealPlanRule[] {
  const plan = planFor(ctx, userId);
  return view(ctx, plan, rulesOf(ctx, plan.id));
}

/** Slots must be the plan's, categories and the label must exist: 400 otherwise */
function assertValid(ctx: Ctx, plan: MealPlanRow, input: RuleFilters): void {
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

function findRule(ctx: Ctx, plan: MealPlanRow, id: string): MealPlanRuleRow {
  const row = ctx.db.select().from(mealPlanRules).where(and(eq(mealPlanRules.id, id), eq(mealPlanRules.planId, plan.id))).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Rule not found");
  }
  return row;
}

export function createRule(ctx: Ctx, userId: string, input: RuleInput): MealPlanRule {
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

/** Replaces the rule's settings; whose labels count ("mine") stays with the person who created it */
export function replaceRule(ctx: Ctx, userId: string, id: string, input: RuleInput): MealPlanRule {
  const plan = planFor(ctx, userId);
  findRule(ctx, plan, id);
  assertValid(ctx, plan, input);
  const row = ctx.db.update(mealPlanRules).set(input).where(eq(mealPlanRules.id, id)).returning().get();
  markPlanChanged(ctx, plan);
  return view(ctx, plan, [row])[0];
}

export function deleteRule(ctx: Ctx, userId: string, id: string): void {
  const plan = planFor(ctx, userId);
  findRule(ctx, plan, id);
  ctx.db.delete(mealPlanRules).where(eq(mealPlanRules.id, id)).run();
  markPlanChanged(ctx, plan);
}

/**
 * How many recipes the filters of a rule being edited match. The "mine" scope counts the labels of the rule's
 * creator, as the fill does: the viewer for a new rule, the rule's creator for an existing one.
 */
export function previewRule(ctx: Ctx, userId: string, input: RuleFilters): { matchCount: number } {
  const plan = planFor(ctx, userId);
  assertValid(ctx, plan, input);
  const { ruleId, ...filters } = input;
  const createdBy = ruleId ? findRule(ctx, plan, ruleId).createdBy : userId;
  const fill = toFillRule({ ...filters, id: "preview", planId: plan.id, createdBy, position: 0, createdAt: new Date() }, existingIds(ctx.db));
  const today = dateInZone(new Date(), timezoneOf(ctx, plan));
  return { matchCount: loadCandidates(ctx, plan).filter((candidate) => matchesRule({ ...fill, noRepeatDays: null }, candidate, today, [])).length };
}

/** A member who left or was removed takes their labels with them: their "only mine" rules count anyone's labels from then on */
export function releaseRulesOf(tx: Pick<Db, "update" | "select">, householdId: string, userId: string): void {
  const plan = tx.select({ id: mealPlans.id }).from(mealPlans).where(and(eq(mealPlans.ownerType, "household"), eq(mealPlans.ownerId, householdId))).get();
  if (plan) {
    tx.update(mealPlanRules).set({ labelScope: "household" }).where(and(eq(mealPlanRules.planId, plan.id), eq(mealPlanRules.createdBy, userId), eq(mealPlanRules.labelScope, "mine"))).run();
  }
}

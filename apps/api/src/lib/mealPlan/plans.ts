import type { MealSlot } from "@risu/shared/category";
import type { MealPlanInfo, MealPlanSlot, PlanHousehold, planSettingsSchema, slotsSchema } from "@risu/shared/mealPlan";
import type { z } from "zod";
import type { DbConfigCtx, DbCtx, ServiceCtx } from "../../context";
import type { Db, Reader, Writer } from "../../db/connection";
import type { MealPlanRow, MealPlanSlotRow } from "../../db/schema";
import type { ActiveOwner } from "../households/activeOwner";
import { dateInZone } from "@risu/shared/calendarDate";
import { mealSlots } from "@risu/shared/category";
import { isTimeZone, shownName } from "@risu/shared/user";
import { asc, eq } from "drizzle-orm";
import { categories, households, mealPlanRules, mealPlans, mealPlanSlots, user as userTable } from "../../db/schema";
import { defaultSlotOf } from "../categories/defaultCategories";
import { activeOwnerOf, ownedBy } from "../households/activeOwner";
import { CodedHttpException } from "../http/errors";
import { markPlanChanged } from "./planEvents";

const defaultSlotNames: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

/**
 * Each default slot gets a rule from the categories named like it. A slot without such a category gets no rule,
 * since a rule without categories would take every recipe
 */
function createPlan(db: Db, owner: ActiveOwner, userId: string): MealPlanRow {
  return db.transaction((tx) => {
    const plan = tx.insert(mealPlans).values(owner).onConflictDoNothing().returning().get();
    if (!plan) {
      return tx.select().from(mealPlans).where(ownedBy(mealPlans, owner)).get()!;
    }
    const slots = tx
      .insert(mealPlanSlots)
      .values(mealSlots.map((key, position) => ({ planId: plan.id, name: defaultSlotNames[key], key, position })))
      .returning()
      .all();
    const tied = tx.select({ id: categories.id, name: categories.name }).from(categories).all().map((category) => ({ id: category.id, slot: defaultSlotOf(category.name) }));
    const rules = slots.flatMap((slot, position) => {
      const categoryIds = tied.filter((category) => category.slot === slot.key).map((category) => category.id);
      return categoryIds.length === 0
        ? []
        : [{ planId: plan.id, name: slot.name, slotIds: [slot.id], weekdays: [1, 2, 3, 4, 5, 6, 7], categoryIds, labelScope: "household" as const, noRepeatDays: 7, createdBy: userId, position }];
    });
    if (rules.length > 0) {
      tx.insert(mealPlanRules).values(rules).run();
    }
    return plan;
  });
}

/** Household's, else own; created on first use */
export function planFor(ctx: DbCtx, userId: string): MealPlanRow {
  const owner = activeOwnerOf(ctx.db, userId);
  return ctx.db.select().from(mealPlans).where(ownedBy(mealPlans, owner)).get() ?? createPlan(ctx.db, owner, userId);
}

/** Manager's or user's zone, else the server's */
export function timezoneOf(ctx: DbConfigCtx, plan: ActiveOwner): string {
  const row =
    plan.ownerType === "household"
      ? ctx.db.select({ timezone: userTable.timezone }).from(households).innerJoin(userTable, eq(userTable.id, households.managerUserId)).where(eq(households.id, plan.ownerId)).get()
      : ctx.db.select({ timezone: userTable.timezone }).from(userTable).where(eq(userTable.id, plan.ownerId)).get();
  // An unknown zone (old data or ICU change) would make date calls throw
  return row?.timezone && isTimeZone(row.timezone) ? row.timezone : ctx.config.server.timezone;
}

export function slotsOf(db: Reader, planId: string): MealPlanSlotRow[] {
  return db.select().from(mealPlanSlots).where(eq(mealPlanSlots.planId, planId)).orderBy(asc(mealPlanSlots.position)).all();
}

export function assertSlot(db: Reader, planId: string, slotId: string): void {
  if (!slotsOf(db, planId).some((slot) => slot.id === slotId)) {
    throw new CodedHttpException(400, "validation_failed", "Unknown slot");
  }
}

const toSlot = ({ id, name, key, position }: MealPlanSlotRow): MealPlanSlot => ({ id, name, key, position });

function planHousehold(db: Reader, householdId: string): PlanHousehold | null {
  const row = db
    .select({ id: households.id, name: households.name, manager: { id: userTable.id, name: userTable.name, displayName: userTable.displayName } })
    .from(households)
    .innerJoin(userTable, eq(userTable.id, households.managerUserId))
    .where(eq(households.id, householdId))
    .get();
  return row ? { id: row.id, name: row.name, manager: { userId: row.manager.id, displayName: shownName(row.manager) } } : null;
}

export function toPlanInfo(ctx: DbConfigCtx, plan: MealPlanRow, now = new Date()): MealPlanInfo {
  const household = plan.ownerType === "household" ? planHousehold(ctx.db, plan.ownerId) : null;
  const timezone = timezoneOf(ctx, plan);
  return { id: plan.id, version: plan.version, household, timezone, today: dateInZone(now, timezone), fillDays: plan.fillDays, useUpIngredients: plan.useUpIngredients, slots: slotsOf(ctx.db, plan.id).map(toSlot) };
}

/**
 * Slots missing from the list are removed with their entries. A list read before the plan changed may lack a
 * slot someone just added, so it may not remove any
 */
export function updateSlots(ctx: ServiceCtx, userId: string, input: z.output<typeof slotsSchema>): MealPlanInfo {
  const plan = planFor(ctx, userId);
  ctx.db.transaction((tx) => {
    const existing = new Map(slotsOf(tx, plan.id).map((slot) => [slot.id, slot]));
    const sentIds = new Set(input.slots.flatMap((slot) => (slot.id ? [slot.id] : [])));
    const version = tx.select({ version: mealPlans.version }).from(mealPlans).where(eq(mealPlans.id, plan.id)).get()?.version;
    if (input.baseVersion !== undefined && input.baseVersion !== version && [...existing.keys()].some((id) => !sentIds.has(id))) {
      throw new CodedHttpException(409, "plan_changed", "The meal plan changed since it was loaded; load it again before removing slots");
    }
    const kept = new Set<string>();
    input.slots.forEach((slot, position) => {
      if (!slot.id) {
        tx.insert(mealPlanSlots).values({ planId: plan.id, name: slot.name, position }).run();
        return;
      }
      const current = existing.get(slot.id);
      if (!current || kept.has(slot.id)) {
        throw new CodedHttpException(400, "validation_failed", "Unknown or repeated slot id");
      }
      kept.add(slot.id);
      // A renamed default slot loses its key
      tx.update(mealPlanSlots)
        .set({ name: slot.name, position, key: slot.name === current.name ? current.key : null })
        .where(eq(mealPlanSlots.id, slot.id))
        .run();
    });
    const removed = [...existing.keys()].filter((id) => !kept.has(id));
    for (const id of removed) {
      tx.delete(mealPlanSlots).where(eq(mealPlanSlots.id, id)).run();
    }
    if (removed.length > 0) {
      for (const rule of tx.select().from(mealPlanRules).where(eq(mealPlanRules.planId, plan.id)).all()) {
        const slotIds = rule.slotIds.filter((id) => !removed.includes(id));
        if (slotIds.length !== rule.slotIds.length) {
          tx.update(mealPlanRules).set({ slotIds }).where(eq(mealPlanRules.id, rule.id)).run();
        }
      }
    }
  });
  markPlanChanged(ctx, plan);
  return toPlanInfo(ctx, planFor(ctx, userId));
}

export function updateSettings(ctx: ServiceCtx, userId: string, patch: z.output<typeof planSettingsSchema>): MealPlanInfo {
  const plan = planFor(ctx, userId);
  ctx.db.update(mealPlans).set(patch).where(eq(mealPlans.id, plan.id)).run();
  markPlanChanged(ctx, plan);
  return toPlanInfo(ctx, planFor(ctx, userId));
}

/** No foreign key to the owner; the rest cascades */
export function deleteMealPlansOf(db: Writer, owner: ActiveOwner): void {
  db.delete(mealPlans).where(ownedBy(mealPlans, owner)).run();
}

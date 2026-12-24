import type { MealSlot } from "@risu/shared/category";
import type { MealPlanInfo, MealPlanSlot, PlanHousehold, planSettingsSchema, slotsSchema } from "@risu/shared/mealPlan";
import type { z } from "zod";
import type { DbConfigCtx, DbCtx, ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { MealPlanRow, MealPlanSlotRow } from "../../db/schema";
import { dateInZone } from "@risu/shared/calendarDate";
import { mealSlots } from "@risu/shared/category";
import { isTimeZone, shownName } from "@risu/shared/user";
import { and, asc, eq } from "drizzle-orm";
import { categories, households, mealPlanRules, mealPlans, mealPlanSlots, user as userTable } from "../../db/schema";
import { defaultSlotOf } from "../categories/defaultCategories";
import { activeOwnerOf } from "../households/activeOwner";
import { memberIdsOfHousehold } from "../households/memberIds";
import { CodedHttpException } from "../http/errors";
import { markPlanChanged } from "./planEvents";

const defaultSlotNames: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

/**
 * First use of a plan: the three default slots, and one rule per slot from the categories named like it
 * ("Dinner" or "Abendessen" for dinner), so a plan with the default categories fills right away. A slot without
 * such a category gets no rule: a rule without categories would take every recipe.
 */
function createPlan(db: Db, owner: { ownerType: "user" | "household"; ownerId: string }, userId: string): MealPlanRow {
  return db.transaction((tx) => {
    const plan = tx.insert(mealPlans).values(owner).onConflictDoNothing().returning().get();
    if (!plan) {
      return tx.select().from(mealPlans).where(and(eq(mealPlans.ownerType, owner.ownerType), eq(mealPlans.ownerId, owner.ownerId))).get()!;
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

/** The plan a user works on (their household's, else their own; created on first use) */
export function planFor(ctx: DbCtx, userId: string): MealPlanRow {
  const owner = activeOwnerOf(ctx.db, userId);
  return ctx.db.select().from(mealPlans).where(and(eq(mealPlans.ownerType, owner.ownerType), eq(mealPlans.ownerId, owner.ownerId))).get() ?? createPlan(ctx.db, owner, userId);
}

/** Who the plan belongs to: the members of its household, or the one user */
export function memberIdsOf(db: Pick<Db, "select">, plan: Pick<MealPlanRow, "ownerType" | "ownerId">): string[] {
  if (plan.ownerType === "user") {
    return [plan.ownerId];
  }
  return memberIdsOfHousehold(db, plan.ownerId);
}

/** A household's plan runs on its manager's time zone, a personal one on the user's own; the server's when they have none */
export function timezoneOf(ctx: DbConfigCtx, plan: Pick<MealPlanRow, "ownerType" | "ownerId">): string {
  const row =
    plan.ownerType === "household"
      ? ctx.db.select({ timezone: userTable.timezone }).from(households).innerJoin(userTable, eq(userTable.id, households.managerUserId)).where(eq(households.id, plan.ownerId)).get()
      : ctx.db.select({ timezone: userTable.timezone }).from(userTable).where(eq(userTable.id, plan.ownerId)).get();
  // A zone the runtime does not know (stored before validation, or dropped from ICU) would make every date call throw
  return row?.timezone && isTimeZone(row.timezone) ? row.timezone : ctx.config.server.timezone;
}

export function slotsOf(db: Pick<Db, "select">, planId: string): MealPlanSlotRow[] {
  return db.select().from(mealPlanSlots).where(eq(mealPlanSlots.planId, planId)).orderBy(asc(mealPlanSlots.position)).all();
}

/** 400 for a slot the plan does not have */
export function assertSlot(db: Pick<Db, "select">, planId: string, slotId: string): void {
  if (!slotsOf(db, planId).some((slot) => slot.id === slotId)) {
    throw new CodedHttpException(400, "validation_failed", "Unknown slot");
  }
}

const toSlot = ({ id, name, key, position }: MealPlanSlotRow): MealPlanSlot => ({ id, name, key, position });

function planHousehold(db: Pick<Db, "select">, householdId: string): PlanHousehold | null {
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
  return { id: plan.id, version: plan.version, household, timezone, today: dateInZone(now, timezone), fillDays: plan.fillDays, showPastDays: plan.showPastDays, useUpIngredients: plan.useUpIngredients, slots: slotsOf(ctx.db, plan.id).map(toSlot) };
}

/**
 * Replaces the slot list: kept slots are renamed and reordered, new ones added, missing ones removed with their entries.
 * A list read before the plan changed may lack a slot someone else just added, so it may not remove slots.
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
      // A renamed default slot is no longer "Breakfast" to the clients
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

/** Plans go with their owner (rules, slots and entries cascade); no foreign key points at the owner */
export function deleteMealPlansOf(db: Pick<Db, "delete">, ownerType: "user" | "household", ownerId: string): void {
  db.delete(mealPlans).where(and(eq(mealPlans.ownerType, ownerType), eq(mealPlans.ownerId, ownerId))).run();
}

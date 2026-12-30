import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { DbCtx, ServiceCtx } from "../../context";
import type { Db, Reader } from "../../db/connection";
import type { MealPlanRow, MealPlanRuleRow } from "../../db/schema";
import type { readerFor } from "../permissions/reader";
import type { Candidate, FillRule } from "./planFill";
import { dateInZone } from "@risu/shared/calendarDate";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { and, eq, inArray, max } from "drizzle-orm";
import { categories, cookedEvents, labels, mealPlanRules, recipeCategories, recipes, userRecipeLabels } from "../../db/schema";
import { dietaryNeedsOf } from "../foods/dietaryNeeds";
import { recipeBatchSize } from "../foods/recipeBatches";
import { storedContentsOf } from "../foods/recipeFoods";
import { memberIdsOfOwner } from "../households/activeOwner";
import { sharedByMembers } from "../recipes/readerScopes";
import { availableSavedIds } from "../recipes/saved";
import { timezoneOf } from "./plans";

/** Members' own (households: `sharedByMembers`) and public recipes they saved */
export function loadCandidates(ctx: ServiceCtx, plan: MealPlanRow): Candidate[] {
  const { db } = ctx;
  const memberIds = memberIdsOfOwner(db, plan);
  const ids = candidateIdsOf(ctx, plan, memberIds);
  if (ids.length === 0) {
    return [];
  }
  const rows = db.select({ id: recipes.id, prepTime: recipes.prepTime, cookingTime: recipes.cookingTime, difficulty: recipes.difficulty }).from(recipes).where(inArray(recipes.id, ids)).all();
  const categoryIds = new Map<string, Set<string>>();
  for (const row of db.select().from(recipeCategories).where(inArray(recipeCategories.recipeId, ids)).all()) {
    categoryIds.set(row.recipeId, (categoryIds.get(row.recipeId) ?? new Set()).add(row.categoryId));
  }
  const labelsByRecipe = new Map<string, Map<string, Set<string>>>();
  for (const row of db
    .select()
    .from(userRecipeLabels)
    .where(and(inArray(userRecipeLabels.recipeId, ids), inArray(userRecipeLabels.userId, memberIds)))
    .all()) {
    const byUser = labelsByRecipe.get(row.recipeId) ?? new Map<string, Set<string>>();
    byUser.set(row.userId, (byUser.get(row.userId) ?? new Set()).add(row.labelId));
    labelsByRecipe.set(row.recipeId, byUser);
  }
  const timezone = timezoneOf(ctx, plan);
  const cooked = new Map(
    db
      .select({ recipeId: cookedEvents.recipeId, last: max(cookedEvents.cookedAt) })
      .from(cookedEvents)
      .where(and(inArray(cookedEvents.recipeId, ids), inArray(cookedEvents.userId, memberIds)))
      .groupBy(cookedEvents.recipeId)
      .all()
      .flatMap((row) => (row.last ? [[row.recipeId, dateInZone(new Date(row.last), timezone)] as const] : []))
  );
  const contents = storedContentsOf(ctx, ids);
  return rows.map((row) => ({
    id: row.id,
    totalMinutes: (row.prepTime + row.cookingTime) / 60,
    difficulty: row.difficulty,
    categoryIds: categoryIds.get(row.id) ?? new Set(),
    labelsByUser: labelsByRecipe.get(row.id) ?? new Map(),
    lastCookedOn: cooked.get(row.id) ?? null,
    contents: contents.get(row.id) ?? new Set(),
  }));
}

export function candidateIdsOf(ctx: ServiceCtx, plan: MealPlanRow, memberIds = memberIdsOfOwner(ctx.db, plan)): string[] {
  const owned = ctx.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(plan.ownerType === "household" ? sharedByMembers(ctx.db, memberIds) : inArray(recipes.ownerId, memberIds))
    .all()
    .map((row) => row.id);
  return [...new Set([...owned, ...memberIds.flatMap((id) => availableSavedIds(ctx, id))])];
}

export function readableIds(ctx: ServiceCtx, ids: readonly string[], readers: readonly ReturnType<typeof readerFor>[]): string[] {
  const readable = new Set<string>();
  for (let start = 0; start < ids.length; start += recipeBatchSize) {
    const rows = ctx.db.select({ id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(inArray(recipes.id, ids.slice(start, start + recipeBatchSize))).all();
    for (const row of rows) {
      if (readers.every((canRead) => canRead(row))) readable.add(row.id);
    }
  }
  return ids.filter((id) => readable.has(id));
}

export function existingIds(db: Db): { categories: Set<string>; labels: Set<string> } {
  return { categories: new Set(db.select({ id: categories.id }).from(categories).all().map((row) => row.id)), labels: new Set(db.select({ id: labels.id }).from(labels).all().map((row) => row.id)) };
}

export interface RuleHealth {
  categoryIds: string[];
  broken: boolean;
  matchNothing: boolean;
}

/** What is left of a rule's categories and label after deletions; see `MealPlanRule.broken` */
export function healthOf(rule: Pick<MealPlanRuleRow, "slotIds" | "categoryIds" | "labelId">, existing: ReturnType<typeof existingIds>): RuleHealth {
  const categoryIds = rule.categoryIds.filter((id) => existing.categories.has(id));
  const labelGone = rule.labelId !== null && !existing.labels.has(rule.labelId);
  const allCategoriesGone = rule.categoryIds.length > 0 && categoryIds.length === 0;
  return {
    categoryIds,
    broken: categoryIds.length !== rule.categoryIds.length || labelGone || rule.slotIds.length === 0,
    matchNothing: allCategoriesGone || labelGone || rule.slotIds.length === 0,
  };
}

/** `needs` of everyone in the plan */
export function toFillRule(row: MealPlanRuleRow, existing: ReturnType<typeof existingIds>, needs: readonly DietaryNeeds[]): FillRule {
  const health = healthOf(row, existing);
  return { ...row, categoryIds: health.categoryIds, matchNothing: health.matchNothing, leavesOut: contentsLeftOut(row.ignoreDietaryNeeds ? [row] : [row, ...needs]) };
}

export const needsInPlan = (db: Reader, plan: MealPlanRow): DietaryNeeds[] => [...dietaryNeedsOf(db, memberIdsOfOwner(db, plan)).values()];

export function rulesOf(ctx: DbCtx, planId: string): MealPlanRuleRow[] {
  return ctx.db.select().from(mealPlanRules).where(eq(mealPlanRules.planId, planId)).orderBy(mealPlanRules.position, mealPlanRules.createdAt).all();
}

export const fillRulesOf = (ctx: DbCtx, plan: MealPlanRow): FillRule[] => {
  const existing = existingIds(ctx.db);
  const needs = needsInPlan(ctx.db, plan);
  return rulesOf(ctx, plan.id).map((row) => toFillRule(row, existing, needs));
};

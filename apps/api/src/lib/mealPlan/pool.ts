import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { DbCtx, ServiceCtx } from "../../context";
import type { Db, Reader } from "../../db/connection";
import type { MealPlanRow, MealPlanRuleRow } from "../../db/schema";
import type { readerFor } from "../permissions/reader";
import type { Candidate, FillRule } from "./planFill";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { chunksOf } from "../../db/chunksOf";
import { categories, labels, mealPlanRules, recipeCategories, recipes, userRecipeLabels } from "../../db/schema";
import { discoverWhere } from "../communities/discoverList";
import { dietaryNeedsOf } from "../foods/dietaryNeeds";
import { recipeBatchSize } from "../foods/recipeBatches";
import { storedContentsOf } from "../foods/recipeFoods";
import { memberIdsOfOwner } from "../households/activeOwner";
import { sharedByMembers } from "../recipes/readerScopes";
import { isOutsideRef, originalRefOf } from "../recipes/recipeRef";
import { availableSavedIds } from "../recipes/saved";
import { outsideCandidates } from "./discoverPool";
import { lastCookedOn } from "./lastCooked";
import { timezoneOf } from "./plans";

const inBatches = <Row>(ids: readonly string[], read: (batch: string[]) => Row[]): Row[] => chunksOf([...ids], recipeBatchSize).flatMap(read);

function categoriesOf(db: Db, ids: readonly string[]): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const row of inBatches(ids, (batch) => db.select().from(recipeCategories).where(inArray(recipeCategories.recipeId, batch)).all())) {
    found.set(row.recipeId, (found.get(row.recipeId) ?? new Set()).add(row.categoryId));
  }
  return found;
}

function labelsOf(db: Db, ids: readonly string[], memberIds: string[]): Map<string, Map<string, Set<string>>> {
  const found = new Map<string, Map<string, Set<string>>>();
  for (const row of inBatches(ids, (batch) => db.select().from(userRecipeLabels).where(and(inArray(userRecipeLabels.recipeId, batch), inArray(userRecipeLabels.userId, memberIds))).all())) {
    const byUser = found.get(row.recipeId) ?? new Map<string, Set<string>>();
    byUser.set(row.userId, (byUser.get(row.userId) ?? new Set()).add(row.labelId));
    found.set(row.recipeId, byUser);
  }
  return found;
}

const candidateColumns = { id: recipes.id, ownerId: recipes.ownerId, prepTime: recipes.prepTime, cookingTime: recipes.cookingTime, difficulty: recipes.difficulty, basedOnPeerKey: recipes.basedOnPeerKey, basedOnRecipeId: recipes.basedOnRecipeId };

/**
 * Members' own (households: `sharedByMembers`) and public recipes they saved. With Discover also those nobody saved or
 * copied, marked `isUnsaved`
 */
export function loadCandidates(ctx: ServiceCtx, plan: MealPlanRow, { withDiscover }: { withDiscover: boolean }): Candidate[] {
  const { db } = ctx;
  const memberIds = memberIdsOfOwner(db, plan);
  const saved = inBatches(candidateIdsOf(ctx, plan, memberIds), (batch) => db.select(candidateColumns).from(recipes).where(inArray(recipes.id, batch)).all());
  const known = new Set(saved.flatMap((row) => [row.id, originalRefOf(row), ...(row.basedOnRecipeId && !row.basedOnPeerKey ? [row.basedOnRecipeId] : [])]));
  const discover = withDiscover ? discoverWhere(ctx) : undefined;
  const unsaved = discover ? db.select(candidateColumns).from(recipes).where(and(discover.local, notInArray(recipes.ownerId, memberIds))).all().filter(({ id }) => !known.has(id)) : [];
  const ids = [...saved, ...unsaved].map(({ id }) => id);
  const categoryIds = categoriesOf(db, ids);
  const labels = labelsOf(db, ids, memberIds);
  const lastCooked = lastCookedOn(db, memberIds, timezoneOf(ctx, plan));
  const contents = storedContentsOf(ctx, ids);
  const toCandidate = (row: typeof saved[number], isUnsaved: boolean): Candidate => {
    const original = originalRefOf(row);
    return {
      id: row.id,
      original,
      isUnsaved,
      totalMinutes: (row.prepTime + row.cookingTime) / 60,
      difficulty: row.difficulty,
      categoryIds: categoryIds.get(row.id) ?? new Set(),
      labelsByUser: labels.get(row.id) ?? new Map(),
      lastCookedOn: lastCooked.get(original) ?? null,
      contents: contents.get(row.id) ?? new Set(),
    };
  };
  return [...saved.map((row) => toCandidate(row, false)), ...unsaved.map((row) => toCandidate(row, true)), ...(discover ? outsideCandidates(ctx, discover.peers, known, lastCooked) : [])];
}

/** For the rules of a slot, or for all */
export const wantsDiscover = (rules: readonly Pick<FillRule, "includeDiscover">[]): boolean => rules.some((rule) => rule.includeDiscover);

export function candidateIdsOf(ctx: ServiceCtx, plan: MealPlanRow, memberIds = memberIdsOfOwner(ctx.db, plan)): string[] {
  const owned = ctx.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(plan.ownerType === "household" ? sharedByMembers(ctx.db, memberIds) : inArray(recipes.ownerId, memberIds))
    .all()
    .map((row) => row.id);
  return [...new Set([...owned, ...memberIds.flatMap((id) => availableSavedIds(ctx, id))])];
}

/** Recipes from elsewhere are for everyone with an account */
export function readableIds(ctx: ServiceCtx, ids: readonly string[], readers: readonly ReturnType<typeof readerFor>[]): string[] {
  const readable = new Set<string>();
  for (let start = 0; start < ids.length; start += recipeBatchSize) {
    const rows = ctx.db.select({ id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(inArray(recipes.id, ids.slice(start, start + recipeBatchSize))).all();
    for (const row of rows) {
      if (readers.every((canRead) => canRead(row))) readable.add(row.id);
    }
  }
  return ids.filter((id) => isOutsideRef(id) || readable.has(id));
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

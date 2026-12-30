import type { FoodContent } from "@risu/shared/foods/contents";
import type { UnsuitableFor } from "@risu/shared/mealPlan";
import type { DbCtx } from "../../context";
import type { MealPlanEntryRow, MealPlanRow, PlannedRecipeRow } from "../../db/schema";
import { sortContents } from "@risu/shared/foods/contents";
import { unsuitableContents } from "@risu/shared/foods/dietaryNeeds";
import { shownName } from "@risu/shared/user";
import { getCatalog } from "../foods/catalog";
import { dietaryNeedsOf } from "../foods/dietaryNeeds";
import { contentsOfRecipe } from "../foods/recipeContents";
import { storedContentsOf } from "../foods/recipeFoods";
import { memberIdsOfOwner } from "../households/activeOwner";
import { ownersById } from "../users/owners";
import { rulesOf } from "./pool";

/** Whom an entry of the plan does not suit. A pick of a rule that ignores dietary needs is meant that way */
export function unsuitableInPlan(ctx: DbCtx, plan: MealPlanRow, recipeIds: readonly string[], copies: ReadonlyMap<string, PlannedRecipeRow>): (entry: Pick<MealPlanEntryRow, "recipeId" | "plannedRecipeId" | "ruleId">) => UnsuitableFor[] {
  const memberIds = memberIdsOfOwner(ctx.db, plan);
  const needs = [...dietaryNeedsOf(ctx.db, memberIds)];
  if (recipeIds.length + copies.size === 0 || needs.every(([, { diet, avoids }]) => diet === null && avoids.length === 0)) return () => [];
  const catalog = getCatalog(ctx);
  const contents = new Map([...storedContentsOf(ctx, recipeIds), ...[...copies].map(([id, { recipe }]) => [id, new Set(contentsOfRecipe(catalog, recipe))] as const)]);
  const people = ownersById(ctx.db, memberIds);
  const ignoring = new Set(rulesOf(ctx, plan.id).filter((rule) => rule.ignoreDietaryNeeds).map((rule) => rule.id));
  return ({ recipeId, plannedRecipeId, ruleId }) => {
    const id = recipeId ?? plannedRecipeId;
    if (!id || (ruleId && ignoring.has(ruleId))) return [];
    return needs.flatMap(([userId, personNeeds]) => {
      const unsuitable = unsuitableContents([...(contents.get(id) ?? [])], personNeeds);
      return unsuitable.length === 0 ? [] : [{ userId, displayName: shownName(people.get(userId)!), contents: unsuitable }];
    });
  };
}

/** What a recipe that is not planned yet contains that does not suit everyone */
export function unsuitableWhenPlanned(ctx: DbCtx, plan: MealPlanRow, recipeId: string): FoodContent[] {
  const people = unsuitableInPlan(ctx, plan, [recipeId], new Map())({ recipeId, plannedRecipeId: null, ruleId: null });
  return sortContents(people.flatMap(({ contents }) => contents));
}

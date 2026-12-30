import type { UnsuitableFor } from "@risu/shared/mealPlan";
import type { DbCtx } from "../../context";
import type { MealPlanEntryRow, MealPlanRow } from "../../db/schema";
import { unsuitableContents } from "@risu/shared/foods/dietaryNeeds";
import { shownName } from "@risu/shared/user";
import { dietaryNeedsOf } from "../foods/dietaryNeeds";
import { storedContentsOf } from "../foods/recipeFoods";
import { memberIdsOfOwner } from "../households/activeOwner";
import { ownersById } from "../users/owners";
import { rulesOf } from "./pool";

/** Whom an entry of the plan does not suit. A pick of a rule that ignores dietary needs is meant that way */
export function unsuitableInPlan(ctx: DbCtx, plan: MealPlanRow, recipeIds: readonly string[]): (entry: Pick<MealPlanEntryRow, "recipeId" | "ruleId">) => UnsuitableFor[] {
  const memberIds = memberIdsOfOwner(ctx.db, plan);
  const needs = [...dietaryNeedsOf(ctx.db, memberIds)];
  if (recipeIds.length === 0 || needs.every(([, { diet, avoids }]) => diet === null && avoids.length === 0)) return () => [];
  const contents = storedContentsOf(ctx, recipeIds);
  const people = ownersById(ctx.db, memberIds);
  const ignoring = new Set(rulesOf(ctx, plan.id).filter((rule) => rule.ignoreDietaryNeeds).map((rule) => rule.id));
  return ({ recipeId, ruleId }) => {
    if (!recipeId || (ruleId && ignoring.has(ruleId))) return [];
    return needs.flatMap(([userId, personNeeds]) => {
      const unsuitable = unsuitableContents([...(contents.get(recipeId) ?? [])], personNeeds);
      return unsuitable.length === 0 ? [] : [{ userId, displayName: shownName(people.get(userId)!), contents: unsuitable }];
    });
  };
}

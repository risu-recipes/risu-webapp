import type { ServiceCtx } from "../../../context";
import type { OutsideRecipe } from "../../recipes/outsideRecipe";
import type { BundleLookups, BundleMealPlan } from "./bundle";
import type { ImportRun } from "./importRun";
import { isSourceKey } from "@risu/shared/source";
import { markPlanChanged } from "../../mealPlan/planEvents";
import { replacePlan } from "../../mealPlan/replacePlan";
import { refOf } from "../../recipes/recipeRef";
import { replaceList } from "../../shopping/replaceList";
import { publishShoppingChanged } from "../../shopping/shoppingEvents";
import { findStoredRecipe } from "../../sources/sourceRecipes";

/** A source shown here knows the pictures; without it the recipe goes without. Another server is asked for them by id */
function withPictures(ctx: ServiceCtx, outside: OutsideRecipe): OutsideRecipe {
  const { server, recipe } = outside;
  if (!isSourceKey(server.key)) {
    return outside;
  }
  return findStoredRecipe(ctx, server.key, recipe.id) ?? { ...outside, recipe: { ...recipe, hasCover: false, stepPictureIds: [] } };
}

/** Each recipe is looked up once, however many meals have it */
function withKnownPictures(ctx: ServiceCtx, plan: BundleMealPlan): BundleMealPlan {
  const known = new Map<string, OutsideRecipe>();
  const entries = plan.entries.map((entry) => {
    if (!entry.outside) return entry;
    const ref = refOf(entry.outside.recipe.id, entry.outside.server.key);
    const outside = known.get(ref) ?? withPictures(ctx, entry.outside);
    known.set(ref, outside);
    return { ...entry, outside };
  });
  return { ...plan, entries };
}

/** Replaces the user's own, never the household's. Others' recipes stay as titles */
export function writePlanning({ ctx, user, bundle, summary }: ImportRun, lookups: BundleLookups): void {
  const mealPlan = bundle.mealPlan && withKnownPictures(ctx, bundle.mealPlan);
  const { plan, list } = ctx.db.transaction((tx) => ({
    plan: mealPlan && replacePlan(tx, user.id, mealPlan, lookups),
    list: bundle.shoppingList && replaceList(tx, user.id, bundle.shoppingList, lookups),
  }));
  if (plan) {
    markPlanChanged(ctx, plan.row);
    summary.imported.planEntries = plan.entries;
  }
  if (list) {
    publishShoppingChanged(ctx, list.row, list.row.version);
    summary.imported.shoppingItems = list.items;
  }
}

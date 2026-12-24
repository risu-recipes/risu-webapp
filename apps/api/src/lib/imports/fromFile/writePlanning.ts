import type { BundleLookups } from "./bundle";
import type { ImportRun } from "./importRun";
import { markPlanChanged } from "../../mealPlan/planEvents";
import { replacePlan } from "../../mealPlan/replacePlan";
import { replaceList } from "../../shopping/replaceList";
import { publishShoppingChanged } from "../../shopping/shoppingEvents";

/**
 * The meal plan and shopping list of a Risu export replace the user's own (not their household's, which belongs to
 * all members). Recipes of other people stay in them by title.
 */
export function writePlanning({ ctx, user, bundle, summary }: ImportRun, lookups: BundleLookups): void {
  const { plan, list } = ctx.db.transaction((tx) => ({
    plan: bundle.mealPlan && replacePlan(tx, user.id, bundle.mealPlan, lookups),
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

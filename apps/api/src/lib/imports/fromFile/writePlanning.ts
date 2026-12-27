import type { BundleLookups } from "./bundle";
import type { ImportRun } from "./importRun";
import { markPlanChanged } from "../../mealPlan/planEvents";
import { replacePlan } from "../../mealPlan/replacePlan";
import { replaceList } from "../../shopping/replaceList";
import { publishShoppingChanged } from "../../shopping/shoppingEvents";

/** Replaces the user's own, never the household's. Others' recipes stay as titles */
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

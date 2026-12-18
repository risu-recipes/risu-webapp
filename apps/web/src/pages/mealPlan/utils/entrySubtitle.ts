import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { i18n } from "../../../i18n/i18n";

/** Who to name under an entry: the person who picked it, in a shared plan, when nothing else (rule, missing recipe) comes first */
export function entryAddedBy(entry: MealPlanEntry, isShared: boolean): MealPlanEntry["addedBy"] {
  if ((entry.recipeId && !entry.available) || entry.source.type === "rule" || !isShared) return null;
  return entry.addedBy;
}

/** The line under an entry's title: why it is there (rule or person), or that its recipe is gone; undefined when there is nothing to add */
export function entrySubtitle(entry: MealPlanEntry, isShared: boolean): string | undefined {
  if (entry.recipeId && !entry.available) return i18n.t("mealPlan:entry.unavailable");
  if (entry.source.type === "rule") {
    return entry.source.ruleName ? i18n.t("mealPlan:entry.byRule", { name: entry.source.ruleName }) : undefined;
  }
  const addedBy = entryAddedBy(entry, isShared);
  return addedBy ? i18n.t("mealPlan:entry.addedBy", { name: addedBy.displayName }) : undefined;
}

import type { MealPlanEntry, MealPlanInfo, MealPlanRule, MealPlanView, PlanHousehold, PlannedCopy } from "@risu/shared/mealPlan";
import { theMealDbKey } from "@risu/shared/source";

/** The household of a shared plan; pass it as `makePlan({ household: planHousehold })` */
export const planHousehold: PlanHousehold = { id: "h1", name: "Home", manager: { userId: "manager", displayName: "Mona" } };

/** The plan's copy of a recipe from a source, for `makeEntry({ recipeId: null, copy: plannedCopy })` */
export const plannedCopy: PlannedCopy = { id: "copy1", server: { key: theMealDbKey, name: "TheMealDB" }, recipeId: "52772", myCopyId: null };

export function makePlan(patch: Partial<MealPlanInfo> = {}): MealPlanInfo {
  return {
    id: "plan1",
    version: 1,
    household: null,
    timezone: "Europe/Berlin",
    today: "2026-12-16",
    fillDays: 7,
    useUpIngredients: true,
    slots: [
      { id: "breakfast", name: "Breakfast", key: "breakfast", position: 0 },
      { id: "lunch", name: "Lunch", key: "lunch", position: 1 },
      { id: "dinner", name: "Dinner", key: "dinner", position: 2 },
    ],
    ...patch,
  };
}

export function makeEntry(patch: Partial<MealPlanEntry> = {}): MealPlanEntry {
  return {
    id: "e1",
    date: "2026-12-16",
    slotId: "dinner",
    title: "Shakshuka",
    recipeId: "r1",
    copy: null,
    available: true,
    recipe: { title: "Shakshuka", totalTime: 1800, difficulty: 1, servings: 4, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [] },
    unsuitableFor: [],
    servings: null,
    note: "",
    source: { type: "manual", ruleId: null, ruleName: null },
    addedBy: { userId: "u1", displayName: "Jan", username: "jan" },
    ...patch,
  };
}

export function makeRule(patch: Partial<MealPlanRule> = {}): MealPlanRule {
  return {
    id: "rule1",
    name: "Weeknight dinners",
    slotIds: ["dinner"],
    weekdays: [1, 2, 3, 4],
    categoryIds: [],
    labelId: null,
    labelScope: "household",
    maxTotalMinutes: 30,
    maxDifficulty: null,
    noRepeatDays: 14,
    notCookedDays: null,
    diet: null,
    avoids: [],
    ignoreDietaryNeeds: false,
    includeDiscover: false,
    createdBy: "u1",
    createdByName: "Jan",
    matchCount: 23,
    broken: false,
    ...patch,
  };
}

export function makeView(entries: MealPlanEntry[] = [], plan: MealPlanInfo = makePlan()): MealPlanView {
  return { plan, from: "2026-12-14", to: "2026-12-20", entries };
}

import type {
  AddMealsInput,
  AddMealsResult,
  CalendarFeed,
  EntryInput,
  EntryPatch,
  MatchesQuery,
  MealPlanEntry,
  MealPlanFillResult,
  MealPlanInfo,
  MealPlanMatches,
  MealPlanRule,
  MealPlanSuggestions,
  MealPlanView,
  PlannedRecipeView,
  PlanToListInput,
  PlanToListResult,
  RuleFilters,
  RuleInput,
} from "@risu/shared/mealPlan";
import type { Recipe } from "@risu/shared/recipe";
import { request } from "./client";

const base = "/meal-plan";
const entry = (id: string) => `${base}/entries/${encodeURIComponent(id)}`;

/** from and to inclusive, at most 62 days */
export function getMealPlan(from: string, to: string): Promise<MealPlanView> {
  return request(base, { query: { from, to } });
}

/** The full list in order; slots without an id are new */
export function saveSlots(slots: { id?: string; name: string }[], baseVersion?: number): Promise<MealPlanInfo> {
  return request(`${base}/slots`, { method: "PUT", body: { slots, baseVersion } });
}

export function saveFillDays(fillDays: number): Promise<MealPlanInfo> {
  return request(`${base}/settings`, { method: "PATCH", body: { fillDays } });
}

export function saveUseUpIngredients(useUpIngredients: boolean): Promise<MealPlanInfo> {
  return request(`${base}/settings`, { method: "PATCH", body: { useUpIngredients } });
}

export function getMatches(query: MatchesQuery): Promise<MealPlanMatches> {
  return request(`${base}/matches`, { query });
}

export function getSuggestions(date: string): Promise<MealPlanSuggestions> {
  return request(`${base}/suggestions`, { query: { date } });
}

export async function listRules(): Promise<MealPlanRule[]> {
  return (await request<{ rules: MealPlanRule[] }>(`${base}/rules`)).rules;
}

export function createRule(input: RuleInput): Promise<MealPlanRule> {
  return request(`${base}/rules`, { method: "POST", body: input });
}

export function replaceRule(id: string, input: RuleInput): Promise<MealPlanRule> {
  return request(`${base}/rules/${encodeURIComponent(id)}`, { method: "PUT", body: input });
}

export function deleteRule(id: string): Promise<void> {
  return request(`${base}/rules/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function previewRule(filters: Omit<RuleFilters, "name">, signal?: AbortSignal): Promise<{ matchCount: number }> {
  return request(`${base}/rules/preview`, { method: "POST", body: filters, signal });
}

/** Replaces what the slot holds */
export function addEntry(input: Partial<EntryInput> & Pick<EntryInput, "date" | "slotId">): Promise<MealPlanEntry> {
  return request(`${base}/entries`, { method: "POST", body: input });
}

/** Moving onto an occupied slot swaps the two */
export function patchEntry(id: string, patch: EntryPatch): Promise<MealPlanEntry> {
  return request(entry(id), { method: "PATCH", body: patch });
}

export function deleteEntry(id: string): Promise<void> {
  return request(entry(id), { method: "DELETE" });
}

export function rerollEntry(id: string): Promise<MealPlanEntry> {
  return request(`${entry(id)}/reroll`, { method: "POST" });
}

/** Without a range, fills today and the days ahead */
export function fillPlan(body: { from?: string; to?: string; regenerate?: boolean } = {}): Promise<MealPlanFillResult> {
  return request(`${base}/fill`, { method: "POST", body });
}

/** Skips what changed since `replaces` was read */
export function addMeals(input: AddMealsInput): Promise<AddMealsResult> {
  return request(`${base}/meals`, { method: "POST", body: input });
}

export async function undoMeals(undoId: string): Promise<void> {
  await request(`${base}/meals/undo`, { method: "POST", body: { undoId } });
}

export function addRangeToList(input: PlanToListInput): Promise<PlanToListResult> {
  return request(`${base}/shopping-list`, { method: "POST", body: input });
}

export function getCalendarFeed(): Promise<CalendarFeed> {
  return request(`${base}/calendar-feed`);
}

/** The old link stops working */
export function renewCalendarFeed(): Promise<CalendarFeed> {
  return request(`${base}/calendar-feed`, { method: "POST" });
}

export function disableCalendarFeed(): Promise<void> {
  return request(`${base}/calendar-feed`, { method: "DELETE" });
}

const plannedRecipe = (id: string) => `${base}/recipes/${encodeURIComponent(id)}`;

/** The plan's copy of a recipe from another server or a source */
export function getPlannedRecipe(id: string): Promise<PlannedRecipeView> {
  return request(plannedRecipe(id));
}

/** Makes it a private recipe of the viewer */
export function copyPlannedRecipe(id: string): Promise<Recipe> {
  return request(`${plannedRecipe(id)}/copy`, { method: "POST" });
}

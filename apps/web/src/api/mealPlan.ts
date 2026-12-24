import type {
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
  PlanToListInput,
  PlanToListResult,
  RuleFilters,
  RuleInput,
} from "@risu/shared/mealPlan";
import { request } from "./client";

const base = "/meal-plan";
const entry = (id: string) => `${base}/entries/${encodeURIComponent(id)}`;

/** The plan with the entries from `from` to `to`, both included (at most 62 days) */
export function getMealPlan(from: string, to: string): Promise<MealPlanView> {
  return request(base, { query: { from, to } });
}

/** The full list of slots in order; slots without an id are new */
export function saveSlots(slots: { id?: string; name: string }[], baseVersion?: number): Promise<MealPlanInfo> {
  return request(`${base}/slots`, { method: "PUT", body: { slots, baseVersion } });
}

export function saveFillDays(fillDays: number): Promise<MealPlanInfo> {
  return request(`${base}/settings`, { method: "PATCH", body: { fillDays } });
}

export function saveShowPastDays(showPastDays: boolean): Promise<MealPlanInfo> {
  return request(`${base}/settings`, { method: "PATCH", body: { showPastDays } });
}

export function saveUseUpIngredients(useUpIngredients: boolean): Promise<MealPlanInfo> {
  return request(`${base}/settings`, { method: "PATCH", body: { useUpIngredients } });
}

/** The recipes the rules allow for a slot of a day, the first `limit` or all of them */
export function getMatches(query: MatchesQuery): Promise<MealPlanMatches> {
  return request(`${base}/matches`, { query });
}

/** Recipes for a slot on `date` that use what is bought for the days before */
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

/** Fills the slot, replacing what it holds */
export function addEntry(input: Partial<EntryInput> & Pick<EntryInput, "date" | "slotId">): Promise<MealPlanEntry> {
  return request(`${base}/entries`, { method: "POST", body: input });
}

/** Swaps the content or moves the entry; moving onto an occupied slot swaps the two */
export function patchEntry(id: string, patch: EntryPatch): Promise<MealPlanEntry> {
  return request(entry(id), { method: "PATCH", body: patch });
}

export function deleteEntry(id: string): Promise<void> {
  return request(entry(id), { method: "DELETE" });
}

export function rerollEntry(id: string): Promise<MealPlanEntry> {
  return request(`${entry(id)}/reroll`, { method: "POST" });
}

/** Fills the empty slots in the range, or today and the days ahead without one */
export function fillPlan(body: { from?: string; to?: string; regenerate?: boolean } = {}): Promise<MealPlanFillResult> {
  return request(`${base}/fill`, { method: "POST", body });
}

export function addRangeToList(input: PlanToListInput): Promise<PlanToListResult> {
  return request(`${base}/shopping-list`, { method: "POST", body: input });
}

export function getCalendarFeed(): Promise<CalendarFeed> {
  return request(`${base}/calendar-feed`);
}

/** Makes a new link; the old one stops working */
export function renewCalendarFeed(): Promise<CalendarFeed> {
  return request(`${base}/calendar-feed`, { method: "POST" });
}

export function disableCalendarFeed(): Promise<void> {
  return request(`${base}/calendar-feed`, { method: "DELETE" });
}

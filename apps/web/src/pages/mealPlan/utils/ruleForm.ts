import type { MealPlanRule, RuleFilters, RuleInput } from "@risu/shared/mealPlan";
import { maxRuleNameLength } from "@risu/shared/mealPlan";

/** A rule as it is edited; the optional filters are null while off */
export interface RuleForm {
  name: string;
  slotIds: string[];
  /** 1 (Monday) to 7 (Sunday) */
  weekdays: number[];
  categoryIds: string[];
  labelId: string | null;
  labelScope: RuleInput["labelScope"];
  maxTotalMinutes: number | null;
  maxDifficulty: number | null;
  noRepeatDays: number | null;
  notCookedDays: number | null;
}

/** What a filter starts at when it is switched on */
export const filterDefaults = { maxTotalMinutes: 30, noRepeatDays: 14, notCookedDays: 30 } as const;

/** The difficulties a rule can cap at, as the API's 1 to 5 scale ("hard" is the top, so no cap) */
export const difficultyCaps = [
  { id: "easy", value: 2 },
  { id: "medium", value: 3 },
] as const;

export const allWeekdays = [1, 2, 3, 4, 5, 6, 7];

/** A new rule: every day, in the first slot, no filters */
export function emptyRuleForm(firstSlotId: string | undefined): RuleForm {
  return {
    name: "",
    slotIds: firstSlotId ? [firstSlotId] : [],
    weekdays: allWeekdays,
    categoryIds: [],
    labelId: null,
    labelScope: "household",
    maxTotalMinutes: null,
    maxDifficulty: null,
    noRepeatDays: null,
    notCookedDays: null,
  };
}

/**
 * The editable fields of a rule. A broken rule loses the categories and label deleted since: the form cannot
 * show them and the API refuses to save them. Only broken rules are touched, so a list that failed to load
 * cannot strip a healthy rule.
 */
export function ruleToForm(rule: MealPlanRule, known: { categoryIds: readonly string[]; labelIds: readonly string[] }): RuleForm {
  const { name, slotIds, weekdays, categoryIds, labelId, labelScope, maxTotalMinutes, maxDifficulty, noRepeatDays, notCookedDays } = rule;
  const form = { name, slotIds, weekdays, categoryIds, labelId, labelScope, maxTotalMinutes, maxDifficulty, noRepeatDays, notCookedDays };
  if (!rule.broken) return form;
  return {
    ...form,
    categoryIds: categoryIds.filter((id) => known.categoryIds.includes(id)),
    labelId: labelId !== null && known.labelIds.includes(labelId) ? labelId : null,
  };
}

/** Whether two forms say the same; the order in which slots, days and categories were picked means nothing */
export function isSameRuleForm(a: RuleForm, b: RuleForm): boolean {
  const comparable = (form: RuleForm) =>
    JSON.stringify({ ...form, slotIds: [...form.slotIds].sort(), weekdays: [...form.weekdays].sort(), categoryIds: [...form.categoryIds].sort() });
  return comparable(a) === comparable(b);
}

export interface RuleFormErrors {
  name: "required" | "tooLong" | null;
  slots: boolean;
  weekdays: boolean;
}

export function validateRuleForm(form: RuleForm): RuleFormErrors {
  const name = form.name.trim();
  return {
    name: name === "" ? "required" : name.length > maxRuleNameLength ? "tooLong" : null,
    slots: form.slotIds.length === 0,
    weekdays: form.weekdays.length === 0,
  };
}

export function hasErrors(errors: RuleFormErrors): boolean {
  return errors.name !== null || errors.slots || errors.weekdays;
}

export function toRuleInput(form: RuleForm): RuleInput {
  return { ...form, name: form.name.trim(), labelScope: form.labelId ? form.labelScope : "household" };
}

/** Body of the live count: the name plays no part (and an empty one would be refused) */
export type PreviewFilters = Omit<RuleFilters, "name">;

/**
 * The filters for the live count. The count ignores slots and weekdays, but the API wants some, so an
 * unfinished form sends placeholders. An existing rule sends its id, so "only mine" counts its creator's labels.
 */
export function previewFilters(form: RuleForm, fallbackSlotId: string, ruleId?: string): PreviewFilters {
  const { name: _name, ...filters } = toRuleInput(form);
  return { ...filters, ...(ruleId ? { ruleId } : {}), slotIds: form.slotIds.length > 0 ? form.slotIds : [fallbackSlotId], weekdays: form.weekdays.length > 0 ? form.weekdays : allWeekdays };
}

/** The difficulty cap as the select's option id; "any" for none or for a cap that allows every level */
export function difficultyCapId(maxDifficulty: number | null): "any" | (typeof difficultyCaps)[number]["id"] {
  if (maxDifficulty === null) return "any";
  return difficultyCaps.find((cap) => maxDifficulty <= cap.value)?.id ?? "any";
}

export function difficultyCapValue(id: string): number | null {
  return difficultyCaps.find((cap) => cap.id === id)?.value ?? null;
}

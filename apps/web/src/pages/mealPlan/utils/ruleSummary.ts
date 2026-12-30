import type { Category } from "@risu/shared/category";
import type { Label } from "@risu/shared/label";
import type { MealPlanRule, MealPlanSlot } from "@risu/shared/mealPlan";
import { i18n } from "@/i18n/i18n";
import { weekdayName } from "@/utils/dates/dayLabels";
import { contentsInText, dietName } from "@/utils/foods/contentText";
import { slotLabel } from "./planEntries";
import { difficultyCapId } from "./ruleForm";

/** "Mon–Thu" for runs of three or more days, else "Sat, Sun"; "Every day" for all */
export function weekdaysText(weekdays: number[]): string {
  const days = [...new Set(weekdays)].toSorted((a, b) => a - b);
  if (days.length === 7) return i18n.t("mealPlan:rules.everyDay");
  const isRun = days.length >= 3 && days.at(-1)! - days[0] === days.length - 1;
  return isRun ? `${weekdayName(days[0])}–${weekdayName(days.at(-1)!)}` : days.map(weekdayName).join(", ");
}

export function slotsText(slotIds: string[], slots: MealPlanSlot[]): string {
  return slots
    .filter((slot) => slotIds.includes(slot.id))
    .map(slotLabel)
    .join(", ");
}

/** The category or label it uses was deleted */
export function ruleProblem(rule: MealPlanRule, labels: Label[]): "label" | "category" | null {
  if (!rule.broken) return null;
  return rule.labelId && !labels.some((label) => label.id === rule.labelId) ? "label" : "category";
}

export interface RuleContext {
  categories: Category[];
  labels: Label[];
  /** The household the plan belongs to, for "anyone in <name>" */
  householdName: string | null;
  /** The viewer, to tell their own "only mine" rules from another member's */
  viewerId?: string;
}

export function filterChips(rule: MealPlanRule, { categories, labels, householdName, viewerId }: RuleContext): { id: string; text: string }[] {
  const chips: { id: string; text: string }[] = [];
  if (rule.includeDiscover) chips.push({ id: "discover", text: i18n.t("mealPlan:rules.chip.withDiscover") });
  const names = rule.categoryIds.map((id) => categories.find((category) => category.id === id)?.name).filter((name): name is string => name !== undefined);
  if (names.length > 0) chips.push({ id: "categories", text: i18n.t("mealPlan:rules.chip.categories", { count: names.length, names: names.join(", ") }) });
  if (rule.diet) chips.push({ id: "diet", text: dietName(rule.diet) });
  if (rule.avoids.length > 0) chips.push({ id: "avoids", text: i18n.t("common:without", { contents: contentsInText(rule.avoids) }) });
  if (rule.ignoreDietaryNeeds) chips.push({ id: "ignoresNeeds", text: i18n.t("mealPlan:rules.chip.ignoresNeeds") });
  const label = labels.find((candidate) => candidate.id === rule.labelId);
  if (label) {
    chips.push({ id: "label", text: i18n.t("mealPlan:rules.chip.label", { name: label.text }) });
    chips.push({ id: "scope", text: scopeText(rule, householdName, viewerId) });
  }
  if (rule.maxTotalMinutes !== null) chips.push({ id: "time", text: i18n.t("mealPlan:rules.chip.maxTime", { minutes: rule.maxTotalMinutes }) });
  if (rule.maxDifficulty !== null && difficultyCapId(rule.maxDifficulty) !== "any") chips.push({ id: "difficulty", text: i18n.t("mealPlan:rules.chip.maxDifficulty", { level: i18n.t(`common:difficulty.${difficultyCapId(rule.maxDifficulty) as "easy" | "medium"}`) }) });
  if (rule.noRepeatDays !== null) chips.push({ id: "noRepeat", text: i18n.t("mealPlan:rules.chip.noRepeat", { count: rule.noRepeatDays }) });
  if (rule.notCookedDays !== null) chips.push({ id: "notCooked", text: i18n.t("mealPlan:rules.chip.notCooked", { count: rule.notCookedDays }) });
  return chips;
}

function scopeText(rule: MealPlanRule, householdName: string | null, viewerId: string | undefined): string {
  if (rule.labelScope !== "mine" && householdName) return i18n.t("mealPlan:rules.chip.anyoneIn", { name: householdName });
  return rule.createdBy !== viewerId && viewerId !== undefined ? i18n.t("mealPlan:rules.chip.onlyPerson", { name: rule.createdByName ?? i18n.t("mealPlan:rules.form.formerMember") }) : i18n.t("mealPlan:rules.chip.onlyMine");
}

import type { AiPlanInput } from "@risu/shared/ai";
import type { FoodContent } from "@risu/shared/foods/contents";
import type { MealPlanEntry, MealPlanInfo } from "@risu/shared/mealPlan";
import type { Candidate, FillRule, PlannedRecipe } from "../../mealPlan/planFill";
import { addDays, datesBetween } from "@risu/shared/calendarDate";
import { rulesFor, slotPool, takenKey } from "../../mealPlan/planFill";

export interface PlanSlot {
  date: string;
  slotId: string;
  slotName: string;
  replaces: { entryId: string; title: string } | null;
  /** Any of them has to match */
  rules: readonly FillRule[];
}

export const planRange = ({ today }: Pick<MealPlanInfo, "today">, days: number) => ({ from: today, to: addDays(today, days - 1) });

/** The slots to suggest something for, in date and slot order. Emptied ones are free, as somebody asks for them now */
export function slotsToFill(plan: Pick<MealPlanInfo, "today" | "slots">, entries: readonly Pick<MealPlanEntry, "id" | "date" | "slotId" | "title">[], input: Pick<AiPlanInput, "days" | "slotIds" | "fromScratch">): Omit<PlanSlot, "rules">[] {
  const { from, to } = planRange(plan, input.days);
  const held = new Map(entries.map((entry) => [takenKey(entry.date, entry.slotId), entry]));
  return datesBetween(from, to).flatMap((date) => plan.slots.filter(({ id }) => input.slotIds.includes(id)).flatMap(({ id, name }) => {
    const entry = held.get(takenKey(date, id));
    return entry && !input.fromScratch ? [] : [{ date, slotId: id, slotName: name, replaces: entry ? { entryId: entry.id, title: entry.title } : null }];
  }));
}

/** Takes everything that suits everyone in the plan */
const openRule = (leavesOut: readonly FoodContent[], includeDiscover: boolean): FillRule => ({
  id: "open",
  name: "",
  slotIds: [],
  weekdays: [],
  categoryIds: [],
  labelId: null,
  labelScope: "household",
  createdBy: null,
  maxTotalMinutes: null,
  maxDifficulty: null,
  noRepeatDays: null,
  notCookedDays: null,
  leavesOut,
  includeDiscover,
  matchNothing: false,
});

/** A slot without a rule that day is open too. `leftOut` is what everyone in the plan needs left out */
export function rulesOfSlot({ date, slotId }: Pick<PlanSlot, "date" | "slotId">, rules: readonly FillRule[], { followRules, includeDiscover }: Pick<AiPlanInput, "followRules" | "includeDiscover">, leftOut: readonly FoodContent[]): FillRule[] {
  const applying = followRules ? rulesFor(rules, slotId, date).filter((rule) => !rule.matchNothing) : [];
  return applying.length > 0 ? applying.map((rule) => ({ ...rule, includeDiscover })) : [openRule(leftOut, includeDiscover)];
}

/** Which of the candidates may go into the slot, next to what is planned */
export const poolOf = ({ date, slotId, rules }: PlanSlot, candidates: readonly Candidate[], planned: readonly PlannedRecipe[]): Candidate[] =>
  slotPool({ rules: rules.map((rule) => ({ ...rule, slotIds: [slotId], weekdays: [1, 2, 3, 4, 5, 6, 7] })), slotId, date, candidates, planned }).map(({ candidate }) => candidate);

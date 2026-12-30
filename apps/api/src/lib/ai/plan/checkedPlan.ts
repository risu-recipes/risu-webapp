import type { Candidate, PlannedRecipe } from "../../mealPlan/planFill";
import type { PlanSlot } from "./planSlots";
import { aiPlanOptions } from "@risu/shared/ai";
import { originalOf } from "../../mealPlan/planFill";
import { poolOf } from "./planSlots";

export interface SlotChoice {
  slot: PlanSlot;
  /** What the AI named, best first */
  wanted: readonly Candidate[];
  /** Suggested before, and the AI changes nothing about it */
  isKept?: boolean;
}

export interface CheckedMeal {
  slot: PlanSlot;
  /** The pick, then what else would fit */
  options: Candidate[];
}

const plannedAs = ({ date }: PlanSlot, { id, original }: Candidate): PlannedRecipe => ({ date, recipeId: id, original });

/**
 * Keeps only what the slot may hold, next to `planned` and the other picks. A recipe is picked twice only for a slot
 * with no other choice. Kept meals come first, so a changed one cannot take their recipe
 */
export function checkedPlan(choices: readonly SlotChoice[], planned: readonly PlannedRecipe[]): CheckedMeal[] {
  const picks = new Map<PlanSlot, Candidate>();
  const fitting = ({ slot, wanted }: SlotChoice): Candidate[] => {
    const others = [...picks].filter(([other]) => other !== slot).map(([other, pick]) => plannedAs(other, pick));
    const allowed = new Set(poolOf(slot, wanted, [...planned, ...others]));
    return [...new Set(wanted)].filter((candidate) => allowed.has(candidate));
  };
  const used = new Set<string>();
  for (const choice of [...choices.filter(({ isKept }) => isKept), ...choices.filter(({ isKept }) => !isKept)]) {
    const options = fitting(choice);
    const pick = options.find((candidate) => !used.has(originalOf(candidate))) ?? options[0];
    if (!pick) continue;
    used.add(originalOf(pick));
    picks.set(choice.slot, pick);
  }
  return choices.flatMap((choice) => {
    const pick = picks.get(choice.slot);
    return pick ? [{ slot: choice.slot, options: [pick, ...fitting(choice).filter((candidate) => !used.has(originalOf(candidate)))].slice(0, aiPlanOptions) }] : [];
  });
}

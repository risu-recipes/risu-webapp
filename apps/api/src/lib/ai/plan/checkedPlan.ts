import type { Candidate, PlannedRecipe } from "../../mealPlan/planFill";
import type { PlanSlot } from "./planSlots";
import { aiPlanOptions } from "@risu/shared/ai";
import { originalOf } from "../../mealPlan/planFill";
import { poolOf } from "./planSlots";

export interface SlotChoice {
  slot: PlanSlot;
  /** What the AI named, best first */
  wanted: readonly Candidate[];
}

export interface CheckedMeal {
  slot: PlanSlot;
  /** The pick, then what else would fit */
  options: Candidate[];
}

const plannedAs = ({ date }: PlanSlot, { id, original }: Candidate): PlannedRecipe => ({ date, recipeId: id, original });

/**
 * Keeps only what the slot may hold, next to `planned` and the other picks. A recipe is picked twice only for a slot
 * with no other choice
 */
export function checkedPlan(choices: readonly SlotChoice[], planned: readonly PlannedRecipe[]): CheckedMeal[] {
  const used = new Set<string>();
  const picks: { slot: PlanSlot; wanted: readonly Candidate[]; pick: Candidate }[] = [];
  for (const { slot, wanted } of choices) {
    const allowed = new Set(poolOf(slot, wanted, [...planned, ...picks.map((other) => plannedAs(other.slot, other.pick))]));
    const fitting = wanted.filter((candidate) => allowed.has(candidate));
    const pick = fitting.find((candidate) => !used.has(originalOf(candidate))) ?? fitting[0];
    if (!pick) continue;
    used.add(originalOf(pick));
    picks.push({ slot, wanted, pick });
  }
  return picks.map(({ slot, wanted, pick }) => {
    const others = picks.filter((other) => other.slot !== slot).map((other) => plannedAs(other.slot, other.pick));
    const allowed = new Set(poolOf(slot, wanted, [...planned, ...others]));
    const further = [...new Set(wanted)].filter((candidate) => allowed.has(candidate) && !used.has(originalOf(candidate)));
    return { slot, options: [pick, ...further].slice(0, aiPlanOptions) };
  });
}

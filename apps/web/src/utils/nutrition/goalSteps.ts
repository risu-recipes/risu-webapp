import type { GoalPercent } from "@risu/shared/nutrition/profile";
import { goalPercentRange } from "@risu/shared/nutrition/profile";

/** The name of each step of the goal, for its translation */
export type GoalStepKey = "loseMore" | "lose" | "keep" | "gain" | "gainMore";
/** The steps that change the day */
export type GoalChangeKey = Exclude<GoalStepKey, "keep">;

const stepKeys: Record<GoalPercent, GoalStepKey> = { [-20]: "loseMore", [-10]: "lose", 0: "keep", 10: "gain", 20: "gainMore" };

/** The step a goal percentage is; anything off the steps counts as keeping the weight */
export function goalStepKey(goalPercent: number): GoalStepKey {
  return stepKeys[goalPercent as GoalPercent] ?? "keep";
}

/** Where a goal sits along the slider, 0 (20% less) to 100 (20% more) */
export function goalPosition(goalPercent: number): number {
  return ((goalPercent - goalPercentRange.min) / (goalPercentRange.max - goalPercentRange.min)) * 100;
}

/** The slider's fill runs from keeping the weight, in the middle, to the goal: where it starts and how long it is, in % */
export function goalFill(goalPercent: number): { start: number; width: number } {
  const from = goalPosition(0);
  const to = goalPosition(goalPercent);
  return { start: Math.min(from, to), width: Math.abs(to - from) };
}

/** Whether the dot of a step lies on the fill towards `goalPercent` (none while keeping the weight) */
export function isOnGoalFill(step: number, goalPercent: number): boolean {
  return goalPercent !== 0 && step * goalPercent >= 0 && Math.abs(step) <= Math.abs(goalPercent);
}

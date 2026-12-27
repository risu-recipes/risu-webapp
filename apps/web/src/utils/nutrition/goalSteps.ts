import type { GoalPercent } from "@risu/shared/nutrition/profile";
import { goalPercentRange } from "@risu/shared/nutrition/profile";

export type GoalStepKey = "loseMore" | "lose" | "keep" | "gain" | "gainMore";

const stepKeys: Record<GoalPercent, GoalStepKey> = { [-20]: "loseMore", [-10]: "lose", 0: "keep", 10: "gain", 20: "gainMore" };

/** The step a goal percentage is; anything off the steps counts as keeping the weight */
export function goalStepKey(goalPercent: number): GoalStepKey {
  return stepKeys[goalPercent as GoalPercent] ?? "keep";
}

export function goalPosition(goalPercent: number): number {
  return ((goalPercent - goalPercentRange.min) / (goalPercentRange.max - goalPercentRange.min)) * 100;
}

export function goalFill(goalPercent: number): { start: number; width: number } {
  const from = goalPosition(0);
  const to = goalPosition(goalPercent);
  return { start: Math.min(from, to), width: Math.abs(to - from) };
}

export function isOnGoalFill(step: number, goalPercent: number): boolean {
  return goalPercent !== 0 && step * goalPercent >= 0 && Math.abs(step) <= Math.abs(goalPercent);
}

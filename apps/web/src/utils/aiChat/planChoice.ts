import type { MealPlanInfo } from "@risu/shared/mealPlan";
import type { PlanRequest } from "./aiPlan";
import { aiPlanDays } from "@risu/shared/ai";
import { readRecord, removeStored, writeJson } from "../deviceStorage";

const storageKey = "risu.aiPlanOptions";

/** The options as the person left them, which stay on the device. Not "start from scratch", as it replaces meals */
export interface PlanChoice {
  /** Null: as many as the plan fills by itself */
  days: number | null;
  /** The others are filled, also those added to the plan later */
  leftOutSlotIds: string[];
  followRules: boolean;
  includeDiscover: boolean;
}

export function storedPlanChoice(): PlanChoice {
  const { days, leftOutSlotIds, followRules, includeDiscover } = readRecord<unknown>(storageKey);
  return {
    days: typeof days === "number" && days >= 1 && days <= aiPlanDays ? Math.round(days) : null,
    leftOutSlotIds: Array.isArray(leftOutSlotIds) ? leftOutSlotIds.filter((id) => typeof id === "string") : [],
    followRules: followRules !== false,
    includeDiscover: includeDiscover !== false,
  };
}

export const storePlanChoice = (choice: PlanChoice) => writeJson(storageKey, choice);

export const clearPlanChoice = () => removeStored(storageKey);

export function toPlanRequest({ days, leftOutSlotIds, followRules, includeDiscover }: PlanChoice, fromScratch: boolean, plan: Pick<MealPlanInfo, "slots" | "fillDays">): PlanRequest {
  return {
    options: {
      days: days ?? Math.min(plan.fillDays, aiPlanDays),
      slotIds: plan.slots.map(({ id }) => id).filter((id) => !leftOutSlotIds.includes(id)),
      followRules,
      includeDiscover,
      fromScratch,
    },
    slots: plan.slots,
  };
}

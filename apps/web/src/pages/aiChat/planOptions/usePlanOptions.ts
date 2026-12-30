import type { MealPlanRule, MealPlanView } from "@risu/shared/mealPlan";
import type { PlanChoice } from "@/utils/aiChat/planChoice";
import { aiPlanDays } from "@risu/shared/ai";
import { addDays } from "@risu/shared/calendarDate";
import { useState } from "react";
import { getMealPlan, listRules } from "@/api/mealPlan";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";
import { storedPlanChoice, storePlanChoice, toPlanRequest } from "@/utils/aiChat/planChoice";
import { localDay } from "@/utils/dates/localDay";

/** A day more on both sides, as it may be another day where the plan is */
async function loadPlan(): Promise<{ view: MealPlanView; rules: MealPlanRule[] }> {
  const today = localDay();
  const [view, rules] = await Promise.all([getMealPlan(addDays(today, -1), addDays(today, aiPlanDays)), listRules()]);
  return { view, rules };
}

const nothing = () => Promise.resolve(null);

/** The options for filling the plan, loaded while they are shown */
export function usePlanOptions(isShown: boolean) {
  const { data, error, retry } = useAsync(isShown ? loadPlan : nothing, useLive().mealPlan);
  const [choice, setChoice] = useState(storedPlanChoice);
  const [fromScratch, setFromScratch] = useState(false);
  const request = data ? toPlanRequest(choice, fromScratch, data.view.plan) : null;

  return {
    ...data,
    error,
    retry,
    /** Null until the plan is loaded */
    request,
    canSend: request !== null && request.options.slotIds.length > 0,
    change: (patch: Partial<PlanChoice>) => {
      const next = { ...choice, ...patch };
      setChoice(next);
      storePlanChoice(next);
    },
    setFromScratch,
  };
}

export type PlanOptionsState = ReturnType<typeof usePlanOptions>;

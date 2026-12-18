import { useMemo } from "react";
import { useMealPlan } from "./useMealPlan";
import { deviceToday } from "./utils/planRange";

/** The plan's slots, household and settings, for the pages that need no entries (rules, settings) */
export function usePlanInfo() {
  const today = useMemo(deviceToday, []);
  const { view, error, isLoading, retry, reload } = useMealPlan({ from: today, to: today });
  return { plan: view?.plan, error, isLoading, retry, reload };
}

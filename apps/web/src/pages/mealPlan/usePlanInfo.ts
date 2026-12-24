import { useMemo } from "react";
import { localDay } from "@/utils/dates/localDay";
import { useMealPlan } from "./useMealPlan";

/** The plan's slots, household and settings, for the pages that need no entries (rules, settings) */
export function usePlanInfo() {
  const today = useMemo(() => localDay(), []);
  const { view, error, isLoading, retry, reload } = useMealPlan({ from: today, to: today });
  return { plan: view?.plan, error, isLoading, retry, reload };
}

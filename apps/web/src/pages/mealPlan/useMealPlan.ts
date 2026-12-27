import type { MealPlanView } from "@risu/shared/mealPlan";
import type { DateRange } from "./utils/planRange";
import { useCallback, useState } from "react";
import { getMealPlan } from "@/api/mealPlan";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";
import { useDayChange } from "./useDayChange";
import { requestRanges } from "./utils/planRange";

async function loadPlan(range: DateRange): Promise<MealPlanView> {
  const views = await Promise.all(requestRanges(range).map(({ from, to }) => getMealPlan(from, to)));
  return { ...views[0], ...range, entries: views.flatMap((view) => view.entries) };
}

/**
 * The plan with its entries in the range; loads again when anyone changes the plan (live), when a new day starts and on `reload`.
 * While another range loads, `view` is still the last one: its `from` and `to` say which days it covers.
 */
export function useMealPlan({ from, to }: DateRange) {
  const { mealPlan: version } = useLive();
  const load = useCallback(() => loadPlan({ from, to }), [from, to]);
  const { data, error, isLoading, retry, reload } = useAsync(load, version);
  const [last, setLast] = useState<MealPlanView>();
  if (data && data !== last) setLast(data);
  const view = data ?? last;
  useDayChange(view?.plan.timezone, reload);
  return { view, error, isLoading, retry, reload };
}

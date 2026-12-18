import type { DateRange } from "./utils/planRange";
import { useCallback, useState } from "react";
import { getMealPlan } from "../../api/mealPlan";
import { useLive } from "../../contexts/liveContext";
import { useAsync } from "../../hooks/useAsync";

/** The plan with its entries in the range; loads again when anyone changes the plan (live) and on `reload` */
export function useMealPlan({ from, to }: DateRange) {
  const { mealPlan: version } = useLive();
  // Counting up loads the plan again without showing a skeleton in between
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => getMealPlan(from, to), [from, to]);
  const { data, error, isLoading, retry } = useAsync(load, version + reloads);
  return { view: data, error, isLoading, retry, reload: () => setReloads((count) => count + 1) };
}

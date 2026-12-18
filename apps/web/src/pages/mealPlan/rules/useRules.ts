import { useState } from "react";
import { listRules } from "../../../api/mealPlan";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";

/** The plan's rules with their health; they load again when anyone changes the plan (live) and on `reload` */
export function useRules() {
  const { mealPlan: version } = useLive();
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(listRules, version + reloads);
  return { rules: data, error, isLoading, retry, reload: () => setReloads((count) => count + 1) };
}

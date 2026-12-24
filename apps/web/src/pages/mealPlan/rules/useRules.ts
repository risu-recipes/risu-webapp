import { listRules } from "@/api/mealPlan";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";

/** The plan's rules with their health; they load again when anyone changes the plan (live) and on `reload` */
export function useRules() {
  const { mealPlan: version } = useLive();
  const { data, error, isLoading, retry, reload } = useAsync(listRules, version);
  return { rules: data, error, isLoading, retry, reload };
}

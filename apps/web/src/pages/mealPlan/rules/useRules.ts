import { listRules } from "@/api/mealPlan";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";

/** Reloads on live plan changes and `reload` */
export function useRules() {
  const { mealPlan: version } = useLive();
  const { data, error, isLoading, retry, reload } = useAsync(listRules, version);
  return { rules: data, error, isLoading, retry, reload };
}

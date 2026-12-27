import type { CookingScope } from "@risu/shared/recipe";
import { useCallback, useMemo } from "react";
import { getCookingHistory } from "@/api/cooked";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";
import { groupByDay, monthRange } from "./cookingDays";

/** Loads again when the household or a recipe changes; marking a recipe as cooked also counts as a recipe change */
export function useCookingHistory(month: string, scope: CookingScope) {
  const { recipes, recipeResyncs, membership } = useLive();
  const load = useCallback(() => {
    const { from, to } = monthRange(month);
    return getCookingHistory(from, to, scope);
  }, [month, scope]);
  const { data, error, isLoading, retry } = useAsync(load, recipes + recipeResyncs + membership);
  const groups = useMemo(() => groupByDay(data?.items ?? []), [data]);
  return { history: data, groups, error, isLoading, retry };
}

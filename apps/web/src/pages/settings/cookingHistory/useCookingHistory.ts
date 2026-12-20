import type { CookingScope } from "@risu/shared/recipe";
import { useCallback, useMemo } from "react";
import { getCookingHistory } from "../../../api/cooked";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";
import { groupByDay, monthRange } from "./cookingDays";

/** The meals of a month, by day; loads again when a recipe changes (a "cooked it" announces itself so) or the household does. */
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

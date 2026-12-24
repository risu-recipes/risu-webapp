import type { CookResults, CookScope } from "@risu/shared/cook";
import { useCallback, useState } from "react";
import { getCookResults } from "../../api/cook";
import { useAsync } from "../../hooks/useAsync";

const noResults: CookResults = { ready: [], almost: [], twoMissing: [] };

/**
 * The recipes for the chosen foods. While a changed search loads, the last results stay on screen, so adding a food
 * does not make the list jump. Without foods there is nothing to load. A changed `refreshKey` (the staples saved, a
 * recipe or the household changed) loads them again.
 */
export function useCookResults(foods: readonly string[], scope: CookScope, category: string | null, refreshKey = 0) {
  const key = foods.join(",");
  const load = useCallback(
    () => (key ? getCookResults(key.split(","), scope, category ?? undefined) : Promise.resolve(noResults)),
    [key, scope, category]
  );
  const { data, error, isLoading, retry } = useAsync(load, refreshKey);
  const [last, setLast] = useState<CookResults>();
  // Only results of a search are kept: without foods there is nothing to show while the first search loads
  if (key && data && data !== last) setLast(data);
  if (!key && last) setLast(undefined);
  return { results: data ?? (error === undefined ? last : undefined), error, isLoading, retry };
}

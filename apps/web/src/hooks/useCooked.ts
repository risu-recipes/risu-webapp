import type { CookedEvent } from "@risu/shared/recipe";
import { useCallback, useState } from "react";
import { listCooked, logCooked } from "../api/cooked";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/**
 * The "cooked it" entries of a recipe (the viewer's and their household's), and a way to add one now.
 * Without an account there are none to load.
 */
export function useCooked(recipeId: string, enabled: boolean) {
  const { recipes: version } = useLive();
  const [added, setAdded] = useState(0);
  const load = useCallback(
    (): Promise<CookedEvent[]> => (enabled ? listCooked(recipeId) : Promise.resolve([])),
    [recipeId, enabled]
  );
  const { data } = useAsync(load, version + added);

  const cookedNow = useCallback(async () => {
    await logCooked(recipeId);
    setAdded((count) => count + 1);
  }, [recipeId]);

  return { events: data ?? [], cookedNow };
}

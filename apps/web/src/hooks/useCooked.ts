import type { CookedEvent } from "@risu/shared/recipe";
import { toast } from "@heroui/react";
import { useCallback, useState } from "react";
import { deleteCooked, listCooked, logCooked } from "../api/cooked";
import { useLive } from "../contexts/liveContext";
import { i18n } from "../i18n/i18n";
import { forgetLogged, rememberLogged } from "../utils/recipeUtils/cookedToday";
import { recipeVersionOf } from "../utils/recipeUtils/recipeVersion";
import { useAsync } from "./useAsync";

const undoTimeout = 6000;

export interface Cooked {
  events: CookedEvent[];
  /** Logs it as cooked now; a failure is left to the caller */
  cookedNow: () => Promise<void>;
  /** Deletes one of the viewer's own entries from the history; a failure is toasted. Answers whether it worked */
  remove: (event: Pick<CookedEvent, "id">) => Promise<boolean>;
}

/**
 * The "cooked it" entries of a recipe (the viewer's and their household's), and a way to add one now: a toast tells it with
 * an Undo button, so a wrong tap does not stay in the counts, and the recipe's ⋯ says so for the rest of the local day.
 * Without an account there are none to load.
 */
export function useCooked(recipeId: string, enabled: boolean): Cooked {
  const version = recipeVersionOf(useLive(), recipeId);
  // The own changes show without waiting for the live channel, which may be down
  const [changes, setChanges] = useState(0);
  const reload = useCallback(() => setChanges((count) => count + 1), []);
  const load = useCallback(
    (): Promise<CookedEvent[]> => (enabled ? listCooked(recipeId) : Promise.resolve([])),
    [recipeId, enabled]
  );
  const { data } = useAsync(load, version + changes);

  const removeEntry = useCallback(async (eventId: string, failure: "recipe:cooked.undoFailed" | "recipe:cooked.removeFailed"): Promise<boolean> => {
    try {
      await deleteCooked(recipeId, eventId);
    } catch (error) {
      console.error(error);
      toast.danger(i18n.t(failure));
      return false;
    } finally {
      reload();
    }
    forgetLogged(recipeId, eventId);
    return true;
  }, [recipeId, reload]);

  const cookedNow = useCallback(async () => {
    const event = await logCooked(recipeId);
    rememberLogged(recipeId, event.id);
    reload();
    const id = toast.success(i18n.t("recipe:cooked.logged"), {
      timeout: undoTimeout,
      actionProps: {
        children: i18n.t("recipe:cooked.undo"),
        variant: "ghost",
        onPress: () => {
          toast.close(id);
          void removeEntry(event.id, "recipe:cooked.undoFailed");
        },
      },
    });
  }, [recipeId, reload, removeEntry]);

  const remove = useCallback((event: Pick<CookedEvent, "id">) => removeEntry(event.id, "recipe:cooked.removeFailed"), [removeEntry]);

  return { events: data ?? [], cookedNow, remove };
}

import type { CookedEvent } from "@risu/shared/recipe";
import { toast } from "@heroui/react";
import { useCallback } from "react";
import { deleteCooked, listCooked, logCooked } from "../api/cooked";
import { useLive } from "../contexts/liveContext";
import { i18n } from "../i18n/i18n";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import { forgetLogged, rememberLogged } from "../utils/recipeUtils/cookedToday";
import { recipeVersionOf } from "../utils/recipeUtils/recipeVersion";
import { undoToast } from "../utils/undoToast";
import { useAsync } from "./useAsync";

export interface Cooked {
  events: CookedEvent[];
  /** Failure is left to the caller */
  cookedNow: () => Promise<void>;
  /** Own entries only; failure is toasted. True if it worked */
  remove: (event: Pick<CookedEvent, "id">) => Promise<boolean>;
}

/** Own and household "cooked it" entries; adding offers Undo against wrong taps. None without an account. */
export function useCooked(recipeId: string, enabled: boolean): Cooked {
  const version = recipeVersionOf(useLive(), recipeId);
  const load = useCallback(
    (): Promise<CookedEvent[]> => (enabled ? listCooked(recipeId) : Promise.resolve([])),
    [recipeId, enabled]
  );
  // `reload` shows own changes even when the live channel is down
  const { data, reload } = useAsync(load, version);

  const removeEntry = useCallback(async (eventId: string, failure: "recipe:cooked.undoFailed" | "recipe:cooked.removeFailed"): Promise<boolean> => {
    try {
      await deleteCooked(recipeId, eventId);
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, i18n.t(failure)));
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
    undoToast(i18n.t("recipe:cooked.logged"), () => void removeEntry(event.id, "recipe:cooked.undoFailed"), toast.success);
  }, [recipeId, reload, removeEntry]);

  const remove = useCallback((event: Pick<CookedEvent, "id">) => removeEntry(event.id, "recipe:cooked.removeFailed"), [removeEntry]);

  return { events: data ?? [], cookedNow, remove };
}

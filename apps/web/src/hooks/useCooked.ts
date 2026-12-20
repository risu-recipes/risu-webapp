import type { CookedEvent } from "@risu/shared/recipe";
import { toast } from "@heroui/react";
import { useCallback, useState } from "react";
import { deleteCooked, listCooked, logCooked } from "../api/cooked";
import { useLive } from "../contexts/liveContext";
import { i18n } from "../i18n/i18n";
import { hideCookedButton, isCookedButtonHidden, localDay, showCookedButton } from "../utils/recipeUtils/cookedHidden";
import { recipeVersionOf } from "../utils/recipeUtils/recipeVersion";
import { useAsync } from "./useAsync";

const undoTimeout = 6000;

/**
 * The "cooked it" entries of a recipe (the viewer's and their household's), and a way to add one now.
 * Adding one tells it in a toast with an Undo button, so a wrong tap does not stay in the counts.
 * `pressedToday` is true for the rest of the local day once it was added here (the button stays hidden; Undo clears it).
 * Without an account there are none to load.
 */
export function useCooked(recipeId: string, enabled: boolean) {
  const version = recipeVersionOf(useLive(), recipeId);
  const [changes, setChanges] = useState(0);
  const load = useCallback(
    (): Promise<CookedEvent[]> => (enabled ? listCooked(recipeId) : Promise.resolve([])),
    [recipeId, enabled]
  );
  const { data } = useAsync(load, version + changes);
  const reload = () => setChanges((count) => count + 1);

  const undo = useCallback(async (eventId: string) => {
    try {
      await deleteCooked(recipeId, eventId);
      showCookedButton(recipeId);
      setChanges((count) => count + 1);
    } catch (error) {
      console.error(error);
      toast.danger(i18n.t("recipe:cooked.undoFailed"));
    }
  }, [recipeId]);

  /** Logs it as cooked now; a failure is left to the caller */
  const cookedNow = useCallback(async () => {
    const event = await logCooked(recipeId);
    hideCookedButton(recipeId);
    reload();
    const id = toast.success(i18n.t("recipe:cooked.logged"), {
      timeout: undoTimeout,
      actionProps: {
        children: i18n.t("recipe:cooked.undo"),
        variant: "ghost",
        onPress: () => {
          toast.close(id);
          void undo(event.id);
        },
      },
    });
  }, [recipeId, undo]);

  /** Deletes one of the viewer's own entries from the history; a failure is toasted */
  const remove = useCallback(async (event: Pick<CookedEvent, "id" | "cookedAt">): Promise<boolean> => {
    try {
      await deleteCooked(recipeId, event.id);
    } catch (error) {
      console.error(error);
      toast.danger(i18n.t("recipe:cooked.removeFailed"));
      return false;
    } finally {
      setChanges((count) => count + 1);
    }
    // Taking back today's entry brings the "Cooked it" button back, as Undo does
    if (localDay(new Date(event.cookedAt)) === localDay()) showCookedButton(recipeId);
    return true;
  }, [recipeId]);

  return { events: data ?? [], cookedNow, remove, pressedToday: isCookedButtonHidden(recipeId) };
}

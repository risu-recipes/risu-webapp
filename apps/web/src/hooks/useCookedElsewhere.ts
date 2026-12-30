import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { deleteCookedElsewhere, logCookedElsewhere } from "../api/cooked";
import { undoToast } from "../utils/undoToast";
import { useToastAction } from "./useToastAction";

/** "Cooked it" for a recipe of another server or a source, with Undo. Failure to log is left to the caller */
export function useCookedElsewhere(serverKey: string, recipeId: string): () => Promise<void> {
  const { t } = useTranslation("recipe");
  const { run } = useToastAction();
  return async () => {
    const { id } = await logCookedElsewhere({ serverKey, recipeId });
    undoToast(t("cooked.logged"), () => void run(() => deleteCookedElsewhere(id), { failure: t("cooked.undoFailed") }), toast.success);
  };
}

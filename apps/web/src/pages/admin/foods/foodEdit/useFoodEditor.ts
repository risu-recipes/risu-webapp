import type { ApiErrorIssue } from "@risu/shared/errors";
import type { AdminFood, FoodInput } from "@risu/shared/foods/foodApi";
import type { FoodForm } from "../utils/foodForm";
import type { ApiRequestError } from "@/api/client";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { createFood, deleteFood, resetFood, restoreFood, updateFood } from "@/api/foods";
import { useBack } from "@/hooks/useBack";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { toFoodInput } from "../utils/foodForm";

const isNameTaken = (error: unknown): error is ApiRequestError => isApiRequestError(error) && error.code === "food_name_taken";

interface FoodEditorOptions {
  /** Another food has some of the names that were sent: the names card says which */
  onNameTaken: (issues: ApiErrorIssue[], input: FoodInput) => void;
  /** Restoring or resetting answered the food as it is now */
  onReplaced: (food: AdminFood) => void;
  /** Runs before the page is left after saving or deleting */
  beforeLeaving: () => void;
}

/**
 * Saving, deleting, restoring and resetting a food (`foodId` unset for a new one). Saving and deleting go back to
 * where the admin came from (the list or "Not matched yet"); restoring and resetting stay and show the new state.
 */
export function useFoodEditor(foodId: string | undefined, { onNameTaken, onReplaced, beforeLeaving }: FoodEditorOptions) {
  const { t } = useTranslation("foods");
  const back = useBack("/admin/foods");
  const leave = () => {
    beforeLeaving();
    back();
  };
  const { isPending, run } = useToastAction();

  // Restoring and resetting bring back names the form may not show (reset), so their clash is told in the toast only
  const replaceWith = async (action: (id: string) => Promise<AdminFood>, { nameTaken, ...messages }: { success: string; failure: string; nameTaken: string }) => {
    if (!foodId) return;
    let food: AdminFood | undefined;
    const done = await run(async () => {
      food = await action(foodId);
    }, { ...messages, errorMessage: (error, fallback) => (isNameTaken(error) ? nameTaken : apiErrorMessage(error, fallback)) });
    if (done && food) onReplaced(food);
  };

  return {
    isPending,
    save: async (form: FoodForm) => {
      const input = toFoodInput(form);
      const done = await run(() => (foodId ? updateFood(foodId, input) : createFood(input)), {
        success: t(foodId ? "edit.toast.saved" : "edit.toast.created"),
        failure: t("edit.toast.saveFailed"),
        errorMessage: (error, fallback) => {
          if (isNameTaken(error)) onNameTaken(error.issues ?? [], input);
          return apiErrorMessage(error, fallback);
        },
      });
      if (done) leave();
    },
    remove: async () => {
      if (!foodId) return;
      if (await run(() => deleteFood(foodId), { success: t("edit.toast.deleted"), failure: t("edit.toast.deleteFailed") })) leave();
    },
    restore: () => replaceWith(restoreFood, { success: t("edit.toast.restored"), failure: t("edit.toast.restoreFailed"), nameTaken: t("errors.restoreNameTaken") }),
    reset: () => replaceWith(resetFood, { success: t("edit.toast.reset"), failure: t("edit.toast.resetFailed"), nameTaken: t("errors.resetNameTaken") }),
  };
}

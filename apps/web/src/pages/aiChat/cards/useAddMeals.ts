import type { SuggestedPlan } from "@/utils/aiChat/aiPlan";
import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { addMeals, undoMeals } from "@/api/mealPlan";
import { useToastAction } from "@/hooks/useToastAction";
import { mealsToAdd } from "@/utils/aiChat/aiPlan";
import { markPlanAdded } from "@/utils/aiChat/chatStore";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { undoToast } from "@/utils/undoToast";

/** Undo brings back everything the meals replaced */
export function useAddMeals(messageId: string) {
  const { t } = useTranslation("ai");
  const { isPending, run } = useToastAction();

  const undo = async (undoId: string) => {
    try {
      await undoMeals(undoId);
      markPlanAdded(messageId, false);
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, t("chat.plan.undoFailed")));
    }
  };

  const add = (plan: SuggestedPlan) =>
    run(async () => {
      const { added, skipped, undoId } = await addMeals(mealsToAdd(plan));
      if (undoId === null) {
        toast.danger(t("chat.plan.nothingAdded"));
        return;
      }
      markPlanAdded(messageId, true);
      const message = [t("chat.plan.added", { count: added }), skipped > 0 && t("chat.plan.skipped", { count: skipped })].filter(Boolean).join(". ");
      undoToast(message, () => void undo(undoId), toast.success);
    }, { failure: t("chat.plan.addFailed") });

  return { isPending, add };
}

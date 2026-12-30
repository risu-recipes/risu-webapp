import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { DateRange } from "./utils/planRange";
import { toast } from "@heroui/react";
import { ListTodo } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { addEntry, copyPlannedRecipe, deleteEntry, fillPlan, patchEntry, rerollEntry } from "@/api/mealPlan";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { toastAction } from "@/utils/toastAction";

export interface Place {
  date: string;
  slotId: string;
}

/** `serverKey` for a recipe from another server or a source */
export interface PickedRecipe {
  recipeId: string;
  serverKey?: string;
}

export type EntryContent = PickedRecipe | { title: string };

/** Each toasts the outcome and reloads the plan on success */
export function useEntryActions(reload: () => void) {
  const { t } = useTranslation("mealPlan");
  const { isPending, run } = useToastAction();
  const navigate = useNavigate();

  const act = async (action: () => Promise<unknown>, messages: Parameters<typeof run>[1]) => {
    const done = await run(action, messages);
    if (done) reload();
    return done;
  };

  return {
    isPending,
    /** Puts a recipe or a text into the slot, replacing what it holds */
    place: ({ date, slotId }: Place, content: EntryContent) => act(() => addEntry({ date, slotId, ...content }), { failure: t("toast.saveFailed") }),
    /** Onto an entry it swaps the two */
    move: (entry: MealPlanEntry, { date, slotId }: Place) => act(() => patchEntry(entry.id, { date, slotId }), { success: t("toast.moved"), failure: t("toast.saveFailed") }),
    /** Servings to shop for (null: the recipe's own) and the note */
    saveDetails: (entry: MealPlanEntry, details: { servings: number | null; note: string }) => act(() => patchEntry(entry.id, details), { success: t("toast.saved"), failure: t("toast.saveFailed") }),
    /** Loads the plan again: its entries say who has a copy. Failure is left to the caller */
    saveCopy: async (copyId: string) => {
      const recipe = await copyPlannedRecipe(copyId);
      reload();
      return recipe;
    },
    clear: (entry: MealPlanEntry) => act(() => deleteEntry(entry.id), { failure: t("toast.saveFailed") }),
    reroll: (entry: MealPlanEntry) =>
      act(() => rerollEntry(entry.id), {
        failure: t("toast.saveFailed"),
        errorMessage: (error, fallback) => apiErrorMessage(error, fallback, { conflict: "mealPlan:toast.noOtherRecipe" }),
      }),
    /** Fills the free slots of the range; `regenerate` first frees the ones rules filled. Answers whether it worked */
    fill: async ({ from, to }: DateRange, regenerate: boolean) => {
      let filled = 0;
      const done = await act(
        async () => {
          filled = (await fillPlan({ from, to, regenerate })).filled;
        },
        { failure: t("toast.fillFailed") }
      );
      // With nothing filled, the way on is the rules (often recipes without the category a rule asks for)
      if (done && filled === 0) toast(t("toast.filled", { count: 0 }), { actionProps: toastAction(ListTodo, t("toast.openRules"), () => navigate("/meal-plan/rules")) });
      else if (done) toast.success(t("toast.filled", { count: filled }));
      return done;
    },
  };
}

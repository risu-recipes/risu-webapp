import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { DateRange } from "./utils/planRange";
import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "../../api/client";
import { addEntry, deleteEntry, fillPlan, patchEntry, rerollEntry } from "../../api/mealPlan";
import { useToastAction } from "../../hooks/useToastAction";

export interface Place {
  date: string;
  slotId: string;
}

export type EntryContent = { recipeId: string } | { title: string };

/** What a person does to the plan's entries; each one tells the outcome in a toast and loads the plan again when it worked */
export function useEntryActions(reload: () => void) {
  const { t } = useTranslation("mealPlan");
  const { isPending, run } = useToastAction();
  const navigate = useNavigate();

  const act = async (action: () => Promise<unknown>, messages: { success?: string; failure: string }) => {
    const done = await run(action, messages);
    if (done) reload();
    return done;
  };

  return {
    isPending,
    /** Puts a recipe or a text into the slot, replacing what it holds */
    place: ({ date, slotId }: Place, content: EntryContent) =>
      act(
        async () => {
          try {
            await addEntry({ date, slotId, ...content });
          } catch (error) {
            throw isApiRequestError(error) && error.code === "recipe_not_shared" ? new Error(t("toast.recipeNotShared")) : error;
          }
        },
        { failure: t("toast.saveFailed") }
      ),
    /** Onto an entry it swaps the two */
    move: (entry: MealPlanEntry, { date, slotId }: Place) => act(() => patchEntry(entry.id, { date, slotId }), { success: t("toast.moved"), failure: t("toast.saveFailed") }),
    /** Servings to shop for (null: the recipe's own) and the note */
    saveDetails: (entry: MealPlanEntry, details: { servings: number | null; note: string }) => act(() => patchEntry(entry.id, details), { success: t("toast.saved"), failure: t("toast.saveFailed") }),
    clear: (entry: MealPlanEntry) => act(() => deleteEntry(entry.id), { failure: t("toast.saveFailed") }),
    reroll: (entry: MealPlanEntry) =>
      act(
        async () => {
          try {
            await rerollEntry(entry.id);
          } catch (error) {
            throw isApiRequestError(error) && error.code === "conflict" ? new Error(t("toast.noOtherRecipe")) : error;
          }
        },
        { failure: t("toast.saveFailed") }
      ),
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
      if (done && filled === 0) toast(t("toast.filled", { count: 0 }), { actionProps: { children: t("toast.openRules"), onPress: () => navigate("/meal-plan/rules") } });
      else if (done) toast.success(t("toast.filled", { count: filled }));
      return done;
    },
  };
}

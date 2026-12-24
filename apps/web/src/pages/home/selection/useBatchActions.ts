import type { RecipeVisibility } from "@risu/shared/recipe";
import type { TickLink } from "./tickSheet/tickState";
import type { BatchCollectionsInput, BatchLinksInput } from "@/api/recipeBatch";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { deleteCollection } from "@/api/collections";
import { changeRecipeCategories, changeRecipeCollections, changeRecipeLabels, changeRecipeVisibility, deleteRecipes } from "@/api/recipeBatch";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { useCategories } from "@/hooks/useCategories";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { undoToast } from "@/utils/undoToast";
import { exportRecipes } from "./more/exportRecipes";

type Undo = () => Promise<unknown>;

/** The other way round is an exact undo, as the answers name only what really changed */
function undoOfLinks<T extends TickLink>(change: (changes: BatchLinksInput) => Promise<unknown>, { added, removed }: { added: TickLink[]; removed: T[] }): Undo | undefined {
  return added.length + removed.length > 0 ? () => change({ add: removed, remove: added }) : undefined;
}

/**
 * What is done with the selected recipes. Each action saves everything or nothing; once it is done `onDone` ends the
 * selection, and a toast says what was done and takes it back. `reload` brings the list up to date, also after a failure,
 * which can mean that a recipe is gone.
 */
export function useBatchActions(onDone: () => void, reload: () => void) {
  const { t } = useTranslation("selection");
  const { isPending, run } = useToastAction();
  const [isShopping, setIsShopping] = useState(false);
  const shoppingList = useShoppingList();
  const categories = useCategories();

  const takeBack = async (undo: Undo) => {
    try {
      await undo();
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, t("undoFailed")));
    }
    reload();
  };

  const finish = (doneText: string, undo?: Undo) => {
    onDone();
    if (undo) undoToast(doneText, () => void takeBack(undo));
    else toast(doneText);
  };

  /** Runs the action, which answers how to undo it if there is something to undo */
  const act = async (doneText: string, action: () => Promise<Undo | undefined>): Promise<boolean> => {
    let undo: Undo | undefined;
    const isDone = await run(async () => {
      undo = await action();
    }, { failure: t("failed") });
    reload();
    if (isDone) finish(doneText, undo);
    return isDone;
  };

  return {
    isPending: isPending || isShopping,
    changeCategories: (changes: BatchLinksInput, count: number) =>
      act(t("done.categories", { count }), async () => undoOfLinks(changeRecipeCategories, await changeRecipeCategories(changes))),
    changeLabels: (changes: BatchLinksInput, count: number) =>
      act(t("done.labels", { count }), async () => undoOfLinks(changeRecipeLabels, await changeRecipeLabels(changes))),
    changeCollections: (changes: BatchCollectionsInput, count: number) =>
      act(t("done.collections", { count }), async () => {
        const result = await changeRecipeCollections(changes);
        const undoLinks = undoOfLinks(changeRecipeCollections, result);
        if (result.created.length === 0) return undoLinks;
        // The new collections go last, so nothing was taken back when the first part is refused
        return async () => {
          await undoLinks?.();
          await Promise.all(result.created.map(({ id }) => deleteCollection(id)));
        };
      }),
    changeVisibility: (visibility: RecipeVisibility, recipeIds: string[]) =>
      act(t("done.visibility", { count: recipeIds.length }), async () => {
        const { before } = await changeRecipeVisibility([{ visibility, recipeIds }]);
        return before.length > 0 ? () => changeRecipeVisibility(before) : undefined;
      }),
    /** Without `act`, as the shopping list tells its own failures */
    addToShoppingList: async (recipeIds: string[]) => {
      setIsShopping(true);
      const added = await shoppingList.addRecipes(recipeIds).finally(() => setIsShopping(false));
      if (!added) return reload();
      if (added.groupIds.length + added.itemIds.length === 0) finish(t("done.shoppingAlready"));
      else finish(t("done.shopping", { count: recipeIds.length }), () => shoppingList.takeBackRecipes(added));
    },
    exportJson: (recipeIds: string[]) =>
      act(t("done.exported", { count: recipeIds.length }), async () => {
        await exportRecipes(recipeIds, categories);
        return undefined;
      }),
    /** Deletes one's own and takes the others off the saved ones. Without undo: deleted recipes are gone for good */
    remove: (ownIds: string[], savedIds: string[]) =>
      act(ownIds.length > 0 ? t("done.deleted", { count: ownIds.length }) : t("done.unsaved", { count: savedIds.length }), async () => {
        await deleteRecipes([...ownIds, ...savedIds]);
        return undefined;
      }),
  };
}

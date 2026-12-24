import type { RecipeVisibility } from "@risu/shared/recipe";
import type { TickLink } from "./tickSheet/tickState";
import type { BatchCollectionsInput, BatchLinksInput } from "@/api/recipeBatch";
import type { Undo } from "@/components/lists/selection/useBatchRun";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { deleteCollection } from "@/api/collections";
import { changeRecipeCategories, changeRecipeCollections, changeRecipeLabels, changeRecipeVisibility, deleteRecipes } from "@/api/recipeBatch";
import { useBatchRun } from "@/components/lists/selection/useBatchRun";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { useCategories } from "@/hooks/useCategories";
import { exportRecipes } from "./exportRecipes";

/** The other way round is an exact undo, as the answers name only what really changed */
function undoOfLinks<T extends TickLink>(change: (changes: BatchLinksInput) => Promise<unknown>, { added, removed }: { added: TickLink[]; removed: T[] }): Undo | undefined {
  return added.length + removed.length > 0 ? () => change({ add: removed, remove: added }) : undefined;
}

/** What is done with several recipes, each in one request; see `useBatchRun` for what follows */
export function useBatchActions(onDone: () => void, reload: () => void) {
  const { t } = useTranslation("selection");
  const { isPending, act, finish } = useBatchRun(onDone, reload);
  const [isShopping, setIsShopping] = useState(false);
  const shoppingList = useShoppingList();
  const categories = useCategories();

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
    /** Takes the recipes out of one collection; undo puts each back in its place */
    removeFromCollection: (collectionId: string, recipeIds: string[]) =>
      act(t("done.removedFromCollection", { count: recipeIds.length }), async () =>
        undoOfLinks(changeRecipeCollections, await changeRecipeCollections({ remove: [{ id: collectionId, recipeIds }] }))),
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

import type { Collection, CollectionVisibility } from "@risu/shared/collection";
import type { PhotoChange } from "../pages/addRecipe/utils/photoEditor";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "../api/client";
import { addCollectionRecipe, deleteCollection, deleteCollectionCover, putCollectionCover, removeCollectionRecipe, reorderCollection, saveCollection, setCollectionVisibility, unsaveCollection, updateCollection } from "../api/collections";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import { orderAfterMove, orderAfterMoveTo } from "../utils/collections/collectionList";
import { useToastAction } from "./useToastAction";

/** What can be done with an open collection; each action reloads it through `onChanged` and toasts a failure */
export function useCollectionActions(collection: Collection, onChanged: () => void) {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const general = useToastAction();
  // A reorder sent from an old list (a recipe added or removed elsewhere meanwhile) is refused with a 400
  const reorder = useToastAction((error, fallback) => (isApiRequestError(error) && error.status === 400 ? t("collection.changedElsewhere") : apiErrorMessage(error, fallback)));
  const { run } = general;
  const failure = t("collection.failed");

  /** Reloads after a failure too, so the next try starts from what the server has */
  const act = async (action: () => Promise<unknown>, success?: string, runAction = general.run) => {
    const done = await runAction(action, { success, failure });
    onChanged();
    return done;
  };

  return {
    isPending: general.isPending || reorder.isPending,
    /** The details, then the picture when it changed: a new one, or back to the automatic cover */
    edit: (name: string, description: string, picture?: PhotoChange) =>
      act(async () => {
        await updateCollection(collection.id, { name, description });
        if (picture === "remove") await deleteCollectionCover(collection.id);
        else if (picture) await putCollectionCover(collection.id, picture.set);
      }),
    setVisibility: (visibility: CollectionVisibility) => act(() => setCollectionVisibility(collection.id, visibility)),
    /** One after the other, so the collection's order follows the order of the ids; the ones before a failure stay in */
    addRecipes: (recipeIds: string[]) =>
      act(async () => {
        for (const recipeId of recipeIds) await addCollectionRecipe(collection.id, recipeId);
      }, t("addRecipes.added", { count: recipeIds.length })),
    remove: (recipeId: string) => act(() => removeCollectionRecipe(collection.id, recipeId)),
    move: (recipeId: string, direction: "up" | "down") =>
      act(() => reorderCollection(collection.id, orderAfterMove(collection, recipeId, direction)), undefined, reorder.run),
    moveTo: (recipeId: string, toIndex: number) =>
      act(() => reorderCollection(collection.id, orderAfterMoveTo(collection, recipeId, toIndex)), undefined, reorder.run),
    save: () => act(() => saveCollection(collection.id), t("collection.savedToast")),
    unsave: () => act(() => unsaveCollection(collection.id)),
    delete: async () => {
      const done = await run(() => deleteCollection(collection.id), { failure });
      if (done) navigate("/?view=collections", { replace: true });
      return done;
    },
  };
}

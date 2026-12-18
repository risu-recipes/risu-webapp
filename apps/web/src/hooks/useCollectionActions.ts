import type { Collection } from "@risu/shared/collection";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { deleteCollection, removeCollectionRecipe, reorderCollection, saveCollection, setCollectionVisibility, unsaveCollection, updateCollection } from "../api/collections";
import { orderAfterMove } from "../utils/collections/collectionList";
import { useToastAction } from "./useToastAction";

/** What can be done with an open collection; each action reloads it through `onChanged` and toasts a failure */
export function useCollectionActions(collection: Collection, onChanged: () => void) {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  const failure = t("collection.failed");

  const act = async (action: () => Promise<unknown>, success?: string) => {
    const done = await run(action, { success, failure });
    if (done) onChanged();
    return done;
  };

  return {
    isPending,
    rename: (name: string, description: string) => act(() => updateCollection(collection.id, { name, description })),
    setPublic: (isPublic: boolean) => act(() => setCollectionVisibility(collection.id, isPublic ? "public" : "private")),
    remove: (recipeId: string) => act(() => removeCollectionRecipe(collection.id, recipeId)),
    move: (recipeId: string, direction: "up" | "down") =>
      act(() => reorderCollection(collection.id, orderAfterMove(collection, recipeId, direction))),
    save: () => act(() => saveCollection(collection.id), t("collection.savedToast")),
    unsave: () => act(() => unsaveCollection(collection.id)),
    delete: async () => {
      const done = await run(() => deleteCollection(collection.id), { failure });
      if (done) navigate("/?view=collections", { replace: true });
      return done;
    },
  };
}

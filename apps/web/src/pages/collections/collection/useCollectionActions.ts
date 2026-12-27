import type { Collection } from "@risu/shared/collection";
import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { deleteCollection, saveCollection, unsaveCollection, updateCollection } from "@/api/collections";
import { useToastAction } from "@/hooks/useToastAction";
import { undoToast } from "@/utils/undoToast";

/** Each action reloads through `onChanged` and toasts a failure */
export function useCollectionActions(collection: Collection, onChanged: () => void) {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  const failure = t("collection.failed");

  /** Reloads after a failure too, so the next try starts from what the server has */
  const act = async (action: () => Promise<unknown>, success?: string) => {
    const done = await run(action, { success, failure });
    onChanged();
    return done;
  };

  return {
    isPending,
    /** In id order at the end: all or, when one is gone meanwhile, none */
    addRecipes: (recipeIds: string[]) => act(() => updateCollection(collection.id, { recipes: { add: recipeIds } }), t("addRecipes.added", { count: recipeIds.length })),
    removeUnavailable: () => act(() => updateCollection(collection.id, { recipes: { remove: collection.unavailableRecipeIds } })),
    save: () => act(() => saveCollection(collection.id), t("collection.savedToast")),
    unsave: async () => {
      if (!(await act(() => unsaveCollection(collection.id)))) return;
      // Only public collections can be saved again
      if (collection.visibility === "public") undoToast(t("collection.unsavedToast"), () => void act(() => saveCollection(collection.id)));
      else toast(t("collection.unsavedToast"));
    },
    delete: async () => {
      const done = await run(() => deleteCollection(collection.id), { failure });
      if (done) navigate("/?view=collections", { replace: true });
      return done;
    },
  };
}

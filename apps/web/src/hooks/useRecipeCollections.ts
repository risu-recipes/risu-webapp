import type { CollectionMembership } from "@risu/shared/collection";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { addCollectionRecipe, createCollection, listRecipeCollections, removeCollectionRecipe } from "../api/collections";
import { useAsync } from "./useAsync";
import { useToastAction } from "./useToastAction";

/** The viewer's collections with whether each holds the recipe; toggling one or creating a new one reloads them. */
export function useRecipeCollections(recipeId: string) {
  const { t } = useTranslation("community");
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => listRecipeCollections(recipeId), [recipeId]);
  const { data, error, isLoading, retry } = useAsync(load, reloads);
  const { isPending, run } = useToastAction();
  const failure = t("addToCollection.failed");

  const change = async (action: () => Promise<unknown>) => {
    const done = await run(action, { failure });
    if (done) setReloads((count) => count + 1);
    return done;
  };

  return {
    collections: data ?? ([] as CollectionMembership[]),
    isLoading,
    isError: error !== undefined,
    isPending,
    retry,
    toggle: (collection: CollectionMembership) =>
      change(() => (collection.contains ? removeCollectionRecipe(collection.id, recipeId) : addCollectionRecipe(collection.id, recipeId))),
    createAndAdd: (name: string) =>
      change(async () => {
        const created = await createCollection({ name });
        await addCollectionRecipe(created.id, recipeId);
      }),
  };
}

import type { CollectionMembership } from "@risu/shared/collection";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { addCollectionRecipe, createCollection, listRecipeCollections, removeCollectionRecipe } from "../api/collections";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";
import { useToastAction } from "./useToastAction";

/** The viewer's collections with whether each holds the recipe; toggling one or creating a new one reloads them. */
export function useRecipeCollections(recipeId: string) {
  const { t } = useTranslation("community");
  const { collections: liveVersion } = useLive();
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => listRecipeCollections(recipeId), [recipeId]);
  const { data, error, isLoading, retry } = useAsync(load, reloads + liveVersion);
  const { isPending, run } = useToastAction();
  const failure = t("addToCollection.failed");
  // A collection created by a "create and add" whose add failed; trying again reuses it instead of making a twin
  const createdRef = useRef<{ name: string; id: string } | null>(null);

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
        if (createdRef.current?.name !== name) createdRef.current = { name, id: (await createCollection({ name })).id };
        await addCollectionRecipe(createdRef.current.id, recipeId);
        createdRef.current = null;
      }),
  };
}

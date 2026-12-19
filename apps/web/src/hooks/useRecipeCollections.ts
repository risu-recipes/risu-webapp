import type { CollectionMembership } from "@risu/shared/collection";
import { toast } from "@heroui/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { addCollectionRecipe, createCollection, listRecipeCollections, removeCollectionRecipe } from "../api/collections";
import { useLive } from "../contexts/liveContext";
import { accountErrorMessage } from "../utils/auth/accountErrorMessage";
import { useAsync } from "./useAsync";
import { useToastAction } from "./useToastAction";

/**
 * The viewer's collections with whether each holds the recipe. A toggle shows at once and is undone with an error toast
 * when it fails; the list reloads quietly afterwards. Creating a new one reloads it too.
 */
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
  // What the person chose per collection id, shown instead of the loaded value until a reload brings it; `saving`
  // while its request runs
  const [chosen, setChosen] = useState<Record<string, { value: boolean; saving: boolean }>>({});
  const [seenData, setSeenData] = useState(data);
  if (data !== seenData) {
    setSeenData(data);
    setChosen((current) => Object.fromEntries(Object.entries(current).filter(([, choice]) => choice.saving)));
  }

  const change = async (action: () => Promise<unknown>) => {
    const done = await run(action, { failure });
    if (done) setReloads((count) => count + 1);
    return done;
  };

  const toggle = async (collection: CollectionMembership) => {
    // A press on a row whose request is still running would race it
    if (chosen[collection.id]?.saving) return;
    const before = chosen[collection.id]?.value ?? collection.contains;
    setChosen((current) => ({ ...current, [collection.id]: { value: !before, saving: true } }));
    try {
      await (before ? removeCollectionRecipe(collection.id, recipeId) : addCollectionRecipe(collection.id, recipeId));
      setChosen((current) => ({ ...current, [collection.id]: { value: !before, saving: false } }));
      setReloads((count) => count + 1);
    } catch (error) {
      console.error(error);
      setChosen((current) => ({ ...current, [collection.id]: { value: before, saving: false } }));
      toast.danger(accountErrorMessage(error, failure));
    }
  };

  return {
    collections: (data ?? ([] as CollectionMembership[])).map((collection) => ({ ...collection, contains: chosen[collection.id]?.value ?? collection.contains })),
    isLoading,
    isError: error !== undefined,
    isPending,
    retry,
    toggle,
    createAndAdd: (name: string) =>
      change(async () => {
        if (createdRef.current?.name !== name) createdRef.current = { name, id: (await createCollection({ name })).id };
        await addCollectionRecipe(createdRef.current.id, recipeId);
        createdRef.current = null;
      }),
  };
}

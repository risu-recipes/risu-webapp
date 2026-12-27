import type { CollectionMembership } from "@risu/shared/collection";
import { toast } from "@heroui/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { addCollectionRecipe, createCollection, listRecipeCollections, removeCollectionRecipe } from "@/api/collections";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

/** Toggles are optimistic, undone with a toast on failure */
export function useRecipeCollections(recipeId: string) {
  const { t } = useTranslation("community");
  const { collections: liveVersion } = useLive();
  const load = useCallback(() => listRecipeCollections(recipeId), [recipeId]);
  const { data, error, isLoading, retry, reload } = useAsync(load, liveVersion);
  const { isPending, run } = useToastAction();
  const failure = t("addToCollection.failed");
  // Kept when the add failed, so a retry reuses it instead of making a twin
  const createdRef = useRef<{ name: string; id: string } | null>(null);
  // The person's choice per collection id, shown instead of the loaded value until a reload brings it
  const [chosen, setChosen] = useState<Record<string, { value: boolean; saving: boolean }>>({});
  const [seenData, setSeenData] = useState(data);
  if (data !== seenData) {
    setSeenData(data);
    setChosen((current) => Object.fromEntries(Object.entries(current).filter(([, choice]) => choice.saving)));
  }

  const change = async (action: () => Promise<unknown>) => {
    const done = await run(action, { failure });
    if (done) reload();
    return done;
  };

  const toggle = async (collection: CollectionMembership) => {
    // Avoid racing a request that is still running
    if (chosen[collection.id]?.saving) return;
    const before = chosen[collection.id]?.value ?? collection.contains;
    setChosen((current) => ({ ...current, [collection.id]: { value: !before, saving: true } }));
    try {
      await (before ? removeCollectionRecipe(collection.id, recipeId) : addCollectionRecipe(collection.id, recipeId));
      setChosen((current) => ({ ...current, [collection.id]: { value: !before, saving: false } }));
      reload();
    } catch (error) {
      console.error(error);
      setChosen((current) => ({ ...current, [collection.id]: { value: before, saving: false } }));
      toast.danger(apiErrorMessage(error, failure));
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

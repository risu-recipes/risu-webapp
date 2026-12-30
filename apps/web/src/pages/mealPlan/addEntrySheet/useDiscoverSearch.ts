import type { DiscoverRecipe } from "@risu/shared/community";
import { isCommunityRecipe } from "@risu/shared/community";
import { maxSearchLength } from "@risu/shared/schemaParts";
import { useCallback } from "react";
import { listDiscover } from "@/api/discover";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

/** More than this is found faster by typing on */
const shown = 20;

const nothing: DiscoverRecipe[] = [];

/** Recipes the viewer has not saved, from here and elsewhere. An extra below their own: a failed search shows none */
export function useDiscoverSearch(text: string, libraryIds: ReadonlySet<string>) {
  // The server would refuse a longer text
  const wanted = text.trim().slice(0, maxSearchLength);
  const q = useDebouncedValue(wanted);
  const load = useCallback(async () => {
    if (q === "") return { q, items: nothing };
    try {
      return { q, items: (await listDiscover({ q, from: "everywhere", pageSize: shown })).items };
    } catch (error) {
      console.error(error);
      return { q, items: nothing };
    }
  }, [q]);
  const { data } = useAsync(load);
  const isCurrent = data?.q === wanted;
  return {
    found: isCurrent ? data.items.filter((recipe) => isCommunityRecipe(recipe) || !libraryIds.has(recipe.id)) : nothing,
    isLoading: !isCurrent,
  };
}

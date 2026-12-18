import { useCallback, useState } from "react";
import { findUserProfile, getUserProfile } from "../../api/profile";
import { useAsync } from "../../hooks/useAsync";
import { appendRecipes, reachedLastPage } from "../../utils/profile/appendRecipes";

/** A user's public profile by username (or old id link); the first page of recipes comes with it, `loadMore` adds the next ones. */
export function useUserProfile(username: string) {
  const load = useCallback(() => findUserProfile(username), [username]);
  const { data, error, retry } = useAsync(load);
  const [more, setMore] = useState<{ page: number; items: NonNullable<typeof data>["recipes"]["items"]; reachedEnd: boolean }>({ page: 1, items: [], reachedEnd: false });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);

  const recipes = data ? appendRecipes(data.recipes.items, more.items) : [];

  const loadMore = async () => {
    if (!data) return;
    setIsLoadingMore(true);
    setMoreFailed(false);
    try {
      const next = await getUserProfile(data.username, more.page + 1);
      const added = appendRecipes(recipes, next.recipes.items).length - recipes.length;
      setMore((current) => ({ page: current.page + 1, items: appendRecipes(current.items, next.recipes.items), reachedEnd: reachedLastPage(next.recipes, added) }));
    } catch (loadError) {
      console.error(loadError);
      setMoreFailed(true);
    } finally {
      setIsLoadingMore(false);
    }
  };

  return {
    profile: data,
    error,
    retry,
    recipes,
    hasMore: data ? !more.reachedEnd && recipes.length < data.recipes.total : false,
    isLoadingMore,
    moreFailed,
    loadMore,
  };
}

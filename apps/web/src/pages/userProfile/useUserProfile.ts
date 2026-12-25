import type { UserProfile } from "@risu/shared/user";
import { maxRecipePageSize } from "@risu/shared/recipe";
import { useState } from "react";
import { getUserProfile, profilePageSize } from "@/api/profile";
import { usePagedList } from "@/hooks/usePagedList";

/**
 * A user's public profile by username. The recipes are read page by page like every
 * "show more" list: the first page comes with the profile, `loadMore` adds the next ones.
 */
export function useUserProfile(username: string) {
  const [profile, setProfile] = useState<UserProfile | undefined>();
  const list = usePagedList(username, { pageSize: profilePageSize, maxPageSize: maxRecipePageSize }, async (page, pageSize, signal) => {
    if (page === 1) {
      const found = await getUserProfile(username, page, pageSize, signal);
      if (!signal.aborted) setProfile(found);
      return found.recipes;
    }
    return (await getUserProfile(username, page, pageSize, signal)).recipes;
  });

  return {
    // Not the profile of an earlier try while the page loads again, or after it failed
    profile: list.isLoading || list.isError ? undefined : profile,
    error: list.error,
    retry: list.retry,
    recipes: list.items,
    hasMore: list.hasMore,
    isLoadingMore: list.isLoadingMore,
    loadMore: list.loadMore,
  };
}

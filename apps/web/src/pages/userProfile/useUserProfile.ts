import type { UserProfile } from "@risu/shared/user";
import { useState } from "react";
import { findUserProfile, getUserProfile } from "../../api/profile";
import { usePagedList } from "../../hooks/usePagedList";

/**
 * A user's public profile by username (or old id link). The recipes are read page by page like every
 * "show more" list: the first page comes with the profile, `loadMore` adds the next ones.
 */
export function useUserProfile(username: string) {
  const [profile, setProfile] = useState<UserProfile | undefined>();
  const list = usePagedList(username, async (page, signal) => {
    if (page === 1) {
      const found = await findUserProfile(username, signal);
      if (!signal.aborted) setProfile(found);
      return found.recipes;
    }
    // The canonical username: an old id link or other letter case found the profile, but later pages ask by name
    return (await getUserProfile(profile?.username ?? username, page, signal)).recipes;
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

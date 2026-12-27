import type { CommunityName } from "@risu/shared/community";
import { useCallback } from "react";
import { listCommunities } from "@/api/communities";
import { useAuth } from "@/contexts/authContext";
import { useAsync } from "./useAsync";
import { useInstance } from "./useInstance";

const none: CommunityName[] = [];

/** Empty for visitors, while loading and on failure */
export function useCommunities(isNeeded = true): CommunityName[] {
  const { user } = useAuth();
  const { instance } = useInstance();
  const isAsked = isNeeded && user !== null && instance?.communitiesEnabled === true;
  const load = useCallback(() => (isAsked ? listCommunities() : Promise.resolve(none)), [isAsked]);
  return useAsync(load).data ?? none;
}

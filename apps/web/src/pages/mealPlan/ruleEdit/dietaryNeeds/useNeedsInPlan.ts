import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import { shownName } from "@risu/shared/user";
import { useCallback } from "react";
import { getDietaryNeeds } from "@/api/dietaryNeeds";
import { getHousehold } from "@/api/household";
import { useAuth } from "@/contexts/authContext";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";

export interface PersonNeeds extends DietaryNeeds {
  userId: string;
  name: string;
}

/** The diet and allergies of everyone the plan is for; `people` is empty until they are loaded */
export function useNeedsInPlan(isShared: boolean) {
  const { user } = useAuth();
  const { household } = useLive();
  const load = useCallback(async (): Promise<PersonNeeds[]> => {
    if (!isShared) return user ? [{ userId: user.id, name: shownName(user), ...(await getDietaryNeeds()) }] : [];
    const members = (await getHousehold())?.members ?? [];
    return members.map(({ userId, displayName, dietaryNeeds }) => ({ userId, name: displayName, ...dietaryNeeds }));
  }, [isShared, user]);
  const { data: people = [], error, retry } = useAsync(load, household);
  return { people, hasFailed: error !== undefined, retry };
}

import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { useCallback, useMemo } from "react";
import { getNutritionProfile } from "../api/nutritionProfile";
import { useAuth } from "../contexts/authContext";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

// By the id of the person, shared by the recipe pages and the settings
const sharedProfile = sharedRequest<string, NutritionProfile | null>(getNutritionProfile);

/** Puts a saved profile (or null after removing it) in place of the loaded one, for every component that shows it */
export const storeNutritionProfile = sharedProfile.store;

/** Forgets the loaded profile, so a test starts without one */
export const resetNutritionProfileCache = sharedProfile.refresh;

const noProfile = () => Promise.resolve(null);

/**
 * The signed-in person's daily needs and the day worked out from them (null for visitors and without a profile).
 * `isLoading` is true until the first answer.
 */
export function useNutritionProfile() {
  const { user } = useAuth();
  const userId = user?.id;
  const changes = sharedProfile.useChanges();
  const load = useCallback(() => (userId ? sharedProfile.load(userId) : noProfile()), [userId]);
  const { data, error, isLoading, retry } = useAsync(load, changes);
  const profile = data ?? null;
  const needs = useMemo<DailyNeeds | null>(() => (profile ? dailyNeeds(profile, new Date().getFullYear()) : null), [profile]);
  return { profile, needs, isLoading, error, retry };
}

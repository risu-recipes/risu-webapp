import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { useCallback, useMemo } from "react";
import { getNutritionProfile } from "../api/nutritionProfile";
import { useAuth } from "../contexts/authContext";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

// Keyed by person id
const sharedProfile = sharedRequest<string, NutritionProfile | null>(getNutritionProfile);

/** Replaces the loaded profile everywhere with a saved one, or with null after removing it */
export const storeNutritionProfile = sharedProfile.store;

export const resetNutritionProfileCache = sharedProfile.refresh;

const noProfile = () => Promise.resolve(null);

/** Null for visitors and without a profile; `isLoading` until the first answer */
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

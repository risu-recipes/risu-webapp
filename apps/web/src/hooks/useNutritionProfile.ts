import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { getNutritionProfile } from "../api/nutritionProfile";
import { useAuth } from "../contexts/authContext";
import { useAsync } from "./useAsync";

// One request per person and session, shared by the recipe pages and the settings; a save or removal replaces it
let cached: { userId: string; promise: Promise<NutritionProfile | null> } | null = null;
let version = 0;
const listeners = new Set<() => void>();

function sharedProfile(userId: string): Promise<NutritionProfile | null> {
  if (cached?.userId !== userId) {
    const promise = getNutritionProfile().catch((error) => {
      if (cached?.promise === promise) cached = null;
      throw error;
    });
    cached = { userId, promise };
  }
  return cached.promise;
}

function changed() {
  version++;
  listeners.forEach((listener) => listener());
}

/** Puts a saved profile (or null after removing it) in place of the cached one, for every component that shows it */
export function storeNutritionProfile(userId: string, profile: NutritionProfile | null): void {
  cached = { userId, promise: Promise.resolve(profile) };
  changed();
}

/** Forgets the cached profile, so a test starts without one */
export function resetNutritionProfileCache(): void {
  cached = null;
  changed();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const noProfile = () => Promise.resolve(null);

/**
 * The signed-in person's daily needs and the day worked out from them (null for visitors and without a profile).
 * `isLoading` is true until the first answer.
 */
export function useNutritionProfile() {
  const { user } = useAuth();
  const userId = user?.id;
  const current = useSyncExternalStore(subscribe, () => version);
  const load = useCallback(() => (userId ? sharedProfile(userId) : noProfile()), [userId]);
  const { data, error, isLoading, retry } = useAsync(load, current);
  const profile = data ?? null;
  const needs = useMemo<DailyNeeds | null>(() => (profile ? dailyNeeds(profile, new Date().getFullYear()) : null), [profile]);
  return { profile, needs, isLoading, error, retry };
}

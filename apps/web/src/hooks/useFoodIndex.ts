import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import { foodIndexOf } from "@risu/shared/foods/linkRules";
import { foldedFoodNames } from "@risu/shared/foods/search";
import { getFoodNames } from "../api/foods";
import { useAsync } from "./useAsync";

interface FoodIndexState {
  /** Null while first loading and after a failure: names then link to nothing */
  foods: FoodIndex<FoodNameEntry> | null;
  error: unknown;
  retry: () => void;
}

let cached: { body: string; foods: FoodIndex<FoodNameEntry> } | null = null;
let running: Promise<FoodIndex<FoodNameEntry>> | null = null;

/** Folds names while idle, so the first letter typed does not wait */
function warmUp({ foods }: FoodIndex<FoodNameEntry>) {
  const fold = () => foods.forEach(foldedFoodNames);
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(fold);
  else setTimeout(fold, 0);
}

async function loadFoodIndex(): Promise<FoodIndex<FoodNameEntry>> {
  const list = await getFoodNames();
  // A revalidation returns the same body: keep the index and its matcher
  const body = JSON.stringify(list);
  if (cached?.body === body) return cached.foods;
  const foods = foodIndexOf(list);
  cached = { body, foods };
  warmUp(foods);
  return foods;
}

/** One load at a time, shared by every caller */
function sharedLoad(): Promise<FoodIndex<FoodNameEntry>> {
  running ??= loadFoodIndex().finally(() => {
    running = null;
  });
  return running;
}

export function resetFoodIndexCache() {
  cached = null;
  running = null;
}

/** Shows the last list at once while revalidating (ETag); replaced only when changed */
export function useFoodIndex(): FoodIndexState {
  const { data, error, retry } = useAsync(sharedLoad);
  const foods = data ?? cached?.foods ?? null;
  return { foods, error: foods ? undefined : error, retry };
}

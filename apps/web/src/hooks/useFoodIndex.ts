import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import { foodIndexOf } from "@risu/shared/foods/linkRules";
import { foldedFoodNames } from "@risu/shared/foods/search";
import { getFoodNames } from "../api/foods";
import { useAsync } from "./useAsync";

interface FoodIndexState {
  /** Null while the first load runs and when it failed: names then link to nothing */
  foods: FoodIndex<FoodNameEntry> | null;
  /** Set when the load failed */
  error: unknown;
  /** Loads the list again after a failure */
  retry: () => void;
}

/** The last list loaded in this session, with the response it was built from */
let cached: { body: string; foods: FoodIndex<FoodNameEntry> } | null = null;
let running: Promise<FoodIndex<FoodNameEntry>> | null = null;

/** Folds every name for searching while the browser is idle, so the first letter typed does not wait for it */
function warmUp({ foods }: FoodIndex<FoodNameEntry>) {
  const fold = () => foods.forEach(foldedFoodNames);
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(fold);
  else setTimeout(fold, 0);
}

async function loadFoodIndex(): Promise<FoodIndex<FoodNameEntry>> {
  const list = await getFoodNames();
  // The browser answers a revalidation with the same body: the index (and its matcher) is then kept
  const body = JSON.stringify(list);
  if (cached?.body === body) return cached.foods;
  const foods = foodIndexOf(list);
  cached = { body, foods };
  warmUp(foods);
  return foods;
}

/** One load at a time, shared by every caller (the editor's rows, an admin page and its sheet) */
function sharedLoad(): Promise<FoodIndex<FoodNameEntry>> {
  running ??= loadFoodIndex().finally(() => {
    running = null;
  });
  return running;
}

/** Forgets the list, so a test starts without one */
export function resetFoodIndexCache() {
  cached = null;
  running = null;
}

/**
 * The food list with its matcher. The list of an earlier load in this session shows at once while it is loaded
 * again (cheap: the browser revalidates it with its ETag), and is replaced only when it changed.
 */
export function useFoodIndex(): FoodIndexState {
  const { data, error, retry } = useAsync(sharedLoad);
  const foods = data ?? cached?.foods ?? null;
  return { foods, error: foods ? undefined : error, retry };
}

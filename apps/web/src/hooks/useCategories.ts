import type { Category } from "@risu/shared/category";
import { listCategories } from "../api/categories";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

// One request serves every component, and it is made again for each new version
let shared: { version: number; promise: Promise<Category[]> } | null = null;

function sharedCategories(version: number): Promise<Category[]> {
  if (shared?.version !== version) {
    const promise = listCategories().catch((error) => {
      if (shared?.promise === promise) shared = null;
      throw error;
    });
    shared = { version, promise };
  }
  return shared.promise;
}

/** Drops the shared list, so the next read loads the changes (after the admin edited the categories) */
export function refreshCategories(): void {
  shared = null;
}

/** The same empty list while loading, so components that get the list can skip rendering */
const noCategories: Category[] = [];

/** All categories, sorted by name by the server, and whether they are still loading. They load again when anyone changes them. */
export function useCategoryList() {
  const { categories: version } = useLive();
  const { data, isLoading } = useAsync(sharedCategories, version);
  return { categories: data ?? noCategories, isLoading };
}

export function useCategories(): Category[] {
  return useCategoryList().categories;
}

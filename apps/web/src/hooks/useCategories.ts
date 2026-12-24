import type { Category } from "@risu/shared/category";
import { listCategories } from "../api/categories";
import { useLive } from "../contexts/liveContext";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

const sharedCategories = sharedRequest<number, Category[]>(listCategories);

/** Drops the shared list, so the next read loads the changes (after the admin edited the categories) */
export const refreshCategories = sharedCategories.refresh;

/** The same empty list while loading, so components that get the list can skip rendering */
const noCategories: Category[] = [];

/** All categories, sorted by name by the server, and whether they are still loading. They load again when anyone changes them. */
export function useCategoryList() {
  const { categories: version } = useLive();
  const { data, isLoading } = useAsync(sharedCategories.load, version);
  return { categories: data ?? noCategories, isLoading };
}

export function useCategories(): Category[] {
  return useCategoryList().categories;
}

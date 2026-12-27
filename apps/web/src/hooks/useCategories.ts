import type { Category } from "@risu/shared/category";
import { listCategories } from "../api/categories";
import { useLive } from "../contexts/liveContext";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

const sharedCategories = sharedRequest<number, Category[]>(listCategories);

export const refreshCategories = sharedCategories.refresh;

/** Same empty list while loading, so consumers can skip rendering */
const noCategories: Category[] = [];

/** Sorted by name by the server */
export function useCategoryList() {
  const { categories: version } = useLive();
  const { data, isLoading } = useAsync(sharedCategories.load, version);
  return { categories: data ?? noCategories, isLoading };
}

export function useCategories(): Category[] {
  return useCategoryList().categories;
}

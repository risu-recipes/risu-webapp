import type { DiscoverRecipe } from "@risu/shared/community";
import type { Page } from "@risu/shared/page";
import type { DiscoverQuery, RecipeSummary } from "@risu/shared/recipe";
import { maxRecipePageSize } from "@risu/shared/recipe";
import { request } from "./client";

type DiscoverParams = Partial<Omit<DiscoverQuery, "page" | "pageSize">> & { page?: number; pageSize?: number };

/** Public recipes of everyone; `q` searches title, description, ingredients and category names. With `from` also ones of other servers */
export function listDiscover(query: DiscoverParams = {}, signal?: AbortSignal): Promise<Page<DiscoverRecipe>> {
  return request("/discover", { query, signal });
}

/** Every page of Discover, for the visitor home page. By date, as a rating given between two pages would shift the others */
export async function listAllDiscover(): Promise<RecipeSummary[]> {
  const recipes: RecipeSummary[] = [];
  for (let page = 1; ; page++) {
    const result = await request<Page<RecipeSummary>>("/discover", { query: { sort: "newest", page, pageSize: maxRecipePageSize } });
    recipes.push(...result.items);
    if (page * result.pageSize >= result.total) {
      return recipes;
    }
  }
}

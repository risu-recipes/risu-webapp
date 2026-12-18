import type { Page } from "@risu/shared/admin";
import type { DiscoverQuery, RecipeSummary } from "@risu/shared/recipe";
import { request } from "./client";

type DiscoverParams = Partial<Omit<DiscoverQuery, "page" | "pageSize">> & { page?: number; pageSize?: number };

/** Public recipes of everyone; `q` searches title, description and ingredients */
export function listDiscover(query: DiscoverParams = {}, signal?: AbortSignal): Promise<Page<RecipeSummary>> {
  return request("/discover", { query, signal });
}

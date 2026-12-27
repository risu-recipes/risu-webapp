import type { RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import { request } from "./client";

/** Includes gone saved recipes as stubs */
export function listLibrary(): Promise<{ recipes: RecipeSummary[]; stubs: RecipeStub[] }> {
  return request("/library");
}

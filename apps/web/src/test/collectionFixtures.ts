import type { Collection, CollectionSummary } from "@risu/shared/collection";
import { makeOverview } from "./recipeFixtures";

/** A collection summary as the API returns it, for tests */
export function makeCollectionSummary(patch: Partial<CollectionSummary> = {}): CollectionSummary {
  return {
    id: "c1",
    name: "Weeknight dinners",
    description: "",
    visibility: "private",
    owner: { id: "u1", username: "jan", displayName: "Jan" },
    recipeCount: 0,
    hasCover: false,
    imageVersion: 0,
    coverRecipe: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    saved: false,
    ...patch,
  };
}

/** An open collection, with its recipes */
export function makeCollection(patch: Partial<Collection> = {}): Collection {
  return { ...makeCollectionSummary(), recipes: [], unavailableRecipeIds: [], ...patch, recipeCount: patch.recipes?.length ?? patch.recipeCount ?? 0 };
}

export { makeOverview };

import type { Collection, CollectionSummary } from "@risu/shared/collection";

export function makeCollectionSummary(patch: Partial<CollectionSummary> = {}): CollectionSummary {
  return {
    id: "c1",
    name: "Weeknight dinners",
    description: "",
    visibility: "private",
    owner: { id: "u1", username: "jan", displayName: "Jan" },
    recipeCount: 0,
    hasCover: false,
    coverPosition: { x: 50, y: 50 },
    imageVersion: 0,
    coverRecipe: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    saved: false,
    ...patch,
  };
}

export function makeCollection(patch: Partial<Collection> = {}): Collection {
  return { ...makeCollectionSummary(), recipes: [], unavailableRecipeIds: [], ...patch, recipeCount: patch.recipes?.length ?? patch.recipeCount ?? 0 };
}

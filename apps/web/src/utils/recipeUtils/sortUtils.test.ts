import type { RecipeOverview } from "../../models/recipe";
import type { RecipeSortType } from "./sortUtils";
import { describe, expect, it } from "vitest";
import { makeOverview } from "../../test/recipeFixtures";
import { sortRecipesByType } from "./sortUtils";

const recipe = (patch: Partial<RecipeOverview>): RecipeOverview => makeOverview(patch);

// The fixture recipes belong to u1
const viewerId = "u1";

const sort = (recipes: RecipeOverview[], type: RecipeSortType, direction: boolean) =>
  [...recipes].sort((a, b) => sortRecipesByType(a, b, { type, direction }, viewerId));

describe("sortRecipesByType", () => {
  const recipes = [
    recipe({ id: "a", title: "Banana", rating: 3, createdAt: "2026-03-01T00:00:00Z", prepTime: 100, cookingTime: 0 }),
    recipe({ id: "b", title: "apple", rating: 5, createdAt: "2026-01-01T00:00:00Z", prepTime: 10, cookingTime: 10 }),
    recipe({ id: "c", title: "Cherry", rating: 4, createdAt: "2026-02-01T00:00:00Z", prepTime: 50, cookingTime: 100 }),
  ];
  const ids = (list: RecipeOverview[]) => list.map((r) => r.id);

  it("sorts titles alphabetically, ignoring case", () => {
    expect(ids(sort(recipes, "title", true))).toEqual(["b", "a", "c"]);
    expect(ids(sort(recipes, "title", false))).toEqual(["c", "a", "b"]);
  });

  it("sorts numbers ascending and descending", () => {
    expect(ids(sort(recipes, "rating", true))).toEqual(["a", "c", "b"]);
    expect(ids(sort(recipes, "rating", false))).toEqual(["b", "c", "a"]);
  });

  it("sorts by creation time", () => {
    expect(ids(sort(recipes, "createdOn", false))).toEqual(["a", "c", "b"]);
  });

  it("sorts by prep plus cooking time for totalTime", () => {
    // totals: a 100, b 20, c 150
    expect(ids(sort(recipes, "totalTime", true))).toEqual(["b", "a", "c"]);
    expect(ids(sort(recipes, "totalTime", false))).toEqual(["c", "a", "b"]);
  });

  it("sorts an unrated recipe (rating null) as 0", () => {
    const unrated = recipe({ id: "u", rating: null });
    expect(ids(sort([...recipes, unrated], "rating", true))).toEqual(["u", "a", "c", "b"]);
    expect(
      sortRecipesByType(unrated, recipe({ rating: null }), { type: "rating", direction: true }, viewerId)
    ).toBe(0);
  });

  it("sorts by difficulty, prep time and cooking time", () => {
    const list = [recipe({ id: "x", difficulty: 3, prepTime: 5, cookingTime: 30 }), recipe({ id: "y", difficulty: 1, prepTime: 20, cookingTime: 10 })];
    expect(ids(sort(list, "difficulty", true))).toEqual(["y", "x"]);
    expect(ids(sort(list, "prepTime", true))).toEqual(["x", "y"]);
    expect(ids(sort(list, "cookingTime", true))).toEqual(["y", "x"]);
  });

  it("puts recipes without times or difficulty last in both directions", () => {
    const list = [recipe({ id: "unset", difficulty: 0, prepTime: 0, cookingTime: 0 }), recipe({ id: "x", difficulty: 3, prepTime: 5, cookingTime: 30 }), recipe({ id: "y", difficulty: 1, prepTime: 20, cookingTime: 10 })];
    expect(ids(sort(list, "totalTime", true))).toEqual(["y", "x", "unset"]);
    expect(ids(sort(list, "totalTime", false))).toEqual(["x", "y", "unset"]);
    expect(ids(sort(list, "difficulty", true))).toEqual(["y", "x", "unset"]);
    expect(ids(sort(list, "prepTime", false))).toEqual(["y", "x", "unset"]);
  });

  it("sorts by the rating a card shows: own on own recipes, the community's on others'", () => {
    const own = { id: "u1", username: "jan", displayName: "Jan" };
    const other = { id: "u2", username: "leo", displayName: "Leo" };
    const list = [
      recipe({ id: "mine", owner: own, rating: 2, community: { average: 5, count: 1, mine: null } }),
      recipe({ id: "theirs", owner: other, rating: null, community: { average: 4.5, count: 3, mine: 4 } }),
    ];
    const byRating = [...list].sort((a, b) => sortRecipesByType(a, b, { type: "rating", direction: false }, "u1"));
    expect(ids(byRating)).toEqual(["theirs", "mine"]);
  });
});

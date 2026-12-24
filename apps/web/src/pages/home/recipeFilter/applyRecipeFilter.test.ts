import type { RecipeFilterData } from "./recipeFilterUrlUtils";
import type { RecipeOverview } from "@/models/recipe";
import { describe, expect, it } from "vitest";
import { makeOverview } from "@/test/recipeFixtures";
import { applyRecipeFilter } from "./applyRecipeFilter";
import { DEFAULT_FILTER } from "./recipeFilterUrlUtils";

const recipe = (id: string, patch: Partial<RecipeOverview> = {}): RecipeOverview => makeOverview({ id, title: id, ...patch });

const filter = (patch: Partial<RecipeFilterData>): RecipeFilterData => ({
  ...DEFAULT_FILTER,
  ...patch,
});

const ids = (recipes: RecipeOverview[]) => recipes.map((r) => r.id);

describe("applyRecipeFilter", () => {
  const recipes = [recipe("a"), recipe("b")];

  it("returns everything for the default filter", () => {
    expect(ids(applyRecipeFilter(recipes, DEFAULT_FILTER))).toEqual(["a", "b"]);
  });

  it("does not change the given list", () => {
    applyRecipeFilter(recipes, filter({ search: "a" }));
    expect(ids(recipes)).toEqual(["a", "b"]);
  });

  describe("search", () => {
    const list = [
      recipe("1", { title: "Tomato Soup", description: "Warm" }),
      recipe("2", { title: "Cake", description: "With TOMATO jam" }),
      recipe("3", { title: "Bread", description: "" }),
    ];

    it("matches title and description case-insensitively", () => {
      expect(ids(applyRecipeFilter(list, filter({ search: "tomato" })))).toEqual(["1", "2"]);
      expect(ids(applyRecipeFilter(list, filter({ search: "SOUP" })))).toEqual(["1"]);
    });

    it("ignores a space after the term and accents", () => {
      expect(ids(applyRecipeFilter(list, filter({ search: "soup " })))).toEqual(["1"]);
      expect(ids(applyRecipeFilter([recipe("1", { title: "Crème brûlée" })], filter({ search: "creme" })))).toEqual(["1"]);
    });

    it("finds nothing for an unknown term", () => {
      expect(applyRecipeFilter(list, filter({ search: "pizza" }))).toEqual([]);
    });
  });

  describe("categories", () => {
    const list = [
      recipe("1", { categoryIds: ["c1", "c2"] }),
      recipe("2", { categoryIds: ["c1"] }),
      recipe("3", { categoryIds: [] }),
    ];

    it("requires every selected category", () => {
      expect(ids(applyRecipeFilter(list, filter({ categories: ["c1"] })))).toEqual(["1", "2"]);
      expect(ids(applyRecipeFilter(list, filter({ categories: ["c1", "c2"] })))).toEqual(["1"]);
    });

    it("finds nothing for a category no recipe has", () => {
      expect(applyRecipeFilter(list, filter({ categories: ["c9"] }))).toEqual([]);
    });
  });

  describe("time", () => {
    const list = [
      recipe("29", { prepTime: 10 * 60, cookingTime: 19 * 60 }),
      recipe("30", { prepTime: 10 * 60, cookingTime: 20 * 60 }),
      recipe("59", { prepTime: 59 * 60 }),
      recipe("60", { cookingTime: 60 * 60 }),
      recipe("unset", { prepTime: 0, cookingTime: 0 }),
    ];

    it("is strictly below the limit, adds prep and cooking, and leaves out recipes without times", () => {
      expect(ids(applyRecipeFilter(list, filter({ time: "30" })))).toEqual(["29"]);
      expect(ids(applyRecipeFilter(list, filter({ time: "60" })))).toEqual(["29", "30", "59"]);
    });
  });

  describe("difficulty", () => {
    const list = [
      recipe("unrated", { difficulty: 0 }),
      recipe("2", { difficulty: 2 }),
      recipe("3", { difficulty: 3 }),
      recipe("5", { difficulty: 5 }),
    ];

    it("matches the three levels and leaves out recipes without a difficulty", () => {
      expect(ids(applyRecipeFilter(list, filter({ difficulty: "easy" })))).toEqual(["2"]);
      expect(ids(applyRecipeFilter(list, filter({ difficulty: "medium" })))).toEqual(["3"]);
      expect(ids(applyRecipeFilter(list, filter({ difficulty: "hard" })))).toEqual(["5"]);
    });
  });

  it("combines all conditions", () => {
    const list = [
      recipe("hit", { title: "Soup", categoryIds: ["c1"], prepTime: 600, difficulty: 1 }),
      recipe("other category", { title: "Soup", categoryIds: ["c2"], prepTime: 600, difficulty: 1 }),
      recipe("too slow", { title: "Soup", categoryIds: ["c1"], prepTime: 7200, difficulty: 1 }),
    ];
    const result = applyRecipeFilter(
      list,
      filter({ search: "soup", categories: ["c1"], time: "30", difficulty: "easy" })
    );
    expect(ids(result)).toEqual(["hit"]);
  });

  describe("labels", () => {
    const list = [
      recipe("a", { labelIds: ["l1"] }),
      recipe("b", { labelIds: ["l2"] }),
      recipe("c", { labelIds: ["l1", "l2"] }),
      recipe("d"),
    ];

    it("keeps recipes with at least one of the labels", () => {
      expect(ids(applyRecipeFilter(list, filter({ labels: ["l1"] })))).toEqual(["a", "c"]);
      expect(ids(applyRecipeFilter(list, filter({ labels: ["l1", "l2"] })))).toEqual(["a", "b", "c"]);
    });
  });

  describe("visibility", () => {
    const list = [
      recipe("a", { visibility: "private" }),
      recipe("b", { visibility: "household" }),
      recipe("c", { visibility: "public" }),
    ];

    it("keeps recipes with that visibility", () => {
      expect(ids(applyRecipeFilter(list, filter({ visibility: "household" })))).toEqual(["b"]);
      expect(ids(applyRecipeFilter(list, filter({ visibility: "any" })))).toEqual(["a", "b", "c"]);
    });
  });

  describe("source", () => {
    const mine = { id: "u1", username: "jan", displayName: "Jan" };
    const list = [
      recipe("a", { owner: mine }),
      recipe("b", { owner: { id: "u2", username: "leo", displayName: "Leo" }, saved: true }),
      recipe("c", { owner: { id: "u3", username: "eva", displayName: "Eva" }, visibility: "household" }),
    ];

    it("keeps the viewer's own recipes for mine", () => {
      expect(ids(applyRecipeFilter(list, filter({ source: "mine" }), "u1"))).toEqual(["a"]);
    });

    it("keeps the saved recipes for saved", () => {
      expect(ids(applyRecipeFilter(list, filter({ source: "saved" }), "u1"))).toEqual(["b"]);
    });

    it("keeps everything for any, household recipes of others included", () => {
      expect(ids(applyRecipeFilter(list, filter({ source: "any" }), "u1"))).toEqual(["a", "b", "c"]);
    });
  });
});

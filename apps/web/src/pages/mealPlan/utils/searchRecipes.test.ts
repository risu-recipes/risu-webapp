import { describe, expect, it } from "vitest";
import { makeOverview } from "../../../test/recipeFixtures";
import { maxPickerResults, searchRecipes } from "./searchRecipes";

const recipes = [makeOverview({ id: "1", title: "Tomato soup" }), makeOverview({ id: "2", title: "Apple pie" }), makeOverview({ id: "3", title: "Soup of the day" })];
const ids = (options: ReturnType<typeof searchRecipes>) => options.map((option) => option.recipe.id);

describe("searchRecipes", () => {
  it("finds titles containing the text, ignoring case and sorting by title", () => {
    expect(ids(searchRecipes(recipes, " SOUP "))).toEqual(["3", "1"]);
  });

  it("lists everything for an empty text, by title", () => {
    expect(ids(searchRecipes(recipes, ""))).toEqual(["2", "3", "1"]);
  });

  it("caps the list", () => {
    const many = Array.from({ length: maxPickerResults + 10 }, (_, index) => makeOverview({ id: String(index), title: `Recipe ${index}` }));
    expect(searchRecipes(many, "")).toHaveLength(maxPickerResults);
  });

  it("marks private recipes in a household plan and puts them last", () => {
    const mixed = [makeOverview({ id: "a", title: "Apple pie", visibility: "private" }), makeOverview({ id: "b", title: "Bread", visibility: "household" }), makeOverview({ id: "c", title: "Cake", visibility: "public" })];
    expect(searchRecipes(mixed, "", true).map((option) => [option.recipe.id, option.isPrivate])).toEqual([["b", false], ["c", false], ["a", true]]);
    expect(searchRecipes(mixed, "").map((option) => [option.recipe.id, option.isPrivate])).toEqual([["a", false], ["b", false], ["c", false]]);
  });
});

import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { comparableRecipe } from "./editorRecipe";
import { recipeToJson } from "./recipeJson";
import { hasUnsavedChanges } from "./unsavedChanges";

const recipe = { ...getDefaultRecipe(), title: "Soup" };
const initial = comparableRecipe(recipe);

describe("hasUnsavedChanges", () => {
  it("is false for the recipe as it started", () => {
    expect(hasUnsavedChanges(initial, { ...recipe }, {}, {})).toBe(false);
  });

  it("is true after a field changed, and false again when it is changed back", () => {
    expect(hasUnsavedChanges(initial, { ...recipe, title: "Stew" }, {}, {})).toBe(true);
    expect(hasUnsavedChanges(initial, { ...recipe, title: "Soup" }, {}, {})).toBe(false);
  });

  it("is false for a blank ingredient or an empty group, and true once something is in it", () => {
    const [group] = recipe.ingredientCategories;
    const withIngredient = (name: string, groupName = "") => ({ ...recipe, ingredientCategories: [group!, { name: groupName, ingredients: [{ id: "x", name, amount: 1, unit: "" }] }] });
    expect(hasUnsavedChanges(initial, { ...recipe, ingredientCategories: [{ name: "", ingredients: [] }] }, {}, {})).toBe(false);
    expect(hasUnsavedChanges(initial, withIngredient(""), {}, {})).toBe(false);
    expect(hasUnsavedChanges(initial, withIngredient("R"), {}, {})).toBe(true);
    expect(hasUnsavedChanges(initial, withIngredient("", "Sauce"), {}, {})).toBe(true);
  });

  it("is true with a pending cover or step picture change", () => {
    expect(hasUnsavedChanges(initial, recipe, { photoChange: "remove" }, {})).toBe(true);
    expect(hasUnsavedChanges(initial, recipe, { positionChange: { x: 50, y: 10 } }, {})).toBe(true);
    expect(hasUnsavedChanges(initial, recipe, {}, { s1: "remove" })).toBe(true);
  });

  it("is true while the JSON view holds text that was not put into the form", () => {
    expect(hasUnsavedChanges(initial, recipe, {}, {}, recipeToJson(recipe))).toBe(false);
    expect(hasUnsavedChanges(initial, recipe, {}, {}, "{ \"title\": \"Stew\" }")).toBe(true);
    // The empty field that waits for an answer to be pasted
    expect(hasUnsavedChanges(initial, recipe, {}, {}, " ")).toBe(false);
  });
});

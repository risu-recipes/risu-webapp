import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { comparableRecipe } from "./editorRecipe";
import { recipeToJson } from "./recipeJson";
import { hasUnsavedChanges } from "./unsavedChanges";

const recipe = { ...getDefaultRecipe(), title: "Soup" };
const initial = comparableRecipe(recipe);

describe("hasUnsavedChanges", () => {
  it("is false for the recipe as it started", () => {
    expect(hasUnsavedChanges(initial, { ...recipe }, undefined, {})).toBe(false);
  });

  it("is true after a field changed, and false again when it is changed back", () => {
    expect(hasUnsavedChanges(initial, { ...recipe, title: "Stew" }, undefined, {})).toBe(true);
    expect(hasUnsavedChanges(initial, { ...recipe, title: "Soup" }, undefined, {})).toBe(false);
  });

  it("is false for a blank ingredient or an empty group, and true once something is in it", () => {
    const [group] = recipe.ingredientCategories;
    const withIngredient = (name: string, groupName = "") => ({ ...recipe, ingredientCategories: [group!, { name: groupName, ingredients: [{ id: "x", name, amount: 1, unit: "" }] }] });
    expect(hasUnsavedChanges(initial, { ...recipe, ingredientCategories: [{ name: "", ingredients: [] }] }, undefined, {})).toBe(false);
    expect(hasUnsavedChanges(initial, withIngredient(""), undefined, {})).toBe(false);
    expect(hasUnsavedChanges(initial, withIngredient("R"), undefined, {})).toBe(true);
    expect(hasUnsavedChanges(initial, withIngredient("", "Sauce"), undefined, {})).toBe(true);
  });

  it("is true with a pending cover or step picture change", () => {
    expect(hasUnsavedChanges(initial, recipe, "remove", {})).toBe(true);
    expect(hasUnsavedChanges(initial, recipe, undefined, { s1: "remove" })).toBe(true);
  });

  it("is true while the JSON view holds text that was not put into the form", () => {
    expect(hasUnsavedChanges(initial, recipe, undefined, {}, recipeToJson(recipe))).toBe(false);
    expect(hasUnsavedChanges(initial, recipe, undefined, {}, "{ \"title\": \"Stew\" }")).toBe(true);
    // The empty field that waits for an answer to be pasted
    expect(hasUnsavedChanges(initial, recipe, undefined, {}, " ")).toBe(false);
  });
});

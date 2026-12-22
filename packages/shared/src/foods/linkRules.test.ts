import { describe, expect, it } from "vitest";
import { foodAfterRename, foodChoiceFor, foodLinkOf, foodOfIngredient, unlinkedIngredientsOf, withFood } from "./linkRules";
import { createFoodMatcher } from "./matcher";
import { testAmbiguous, testFoods, testHints } from "./testFoods";

const matcher = createFoodMatcher(testFoods, testAmbiguous);
const foods = { byId: new Map(testFoods.map((food) => [food.id, food])), matcher: createFoodMatcher(testFoods, testAmbiguous, testHints) };

describe("which food an ingredient is", () => {
  it("takes no food, a chosen food, or the food the name matches", () => {
    expect(foodLinkOf(foods, { name: "Red onion", food: "none" }, "en")).toEqual({ kind: "none" });
    expect(foodLinkOf(foods, { name: "Shallots", food: "red-onion" }, "en")).toMatchObject({ kind: "chosen", food: { id: "red-onion" } });
    expect(foodLinkOf(foods, { name: "2 red onions" }, "en")).toMatchObject({ kind: "matched", food: { id: "red-onion" }, spelling: "Red onions" });
    expect(foodLinkOf(foods, { name: "A splash of love" }, "en")).toEqual({ kind: "unlinked" });
    // The amount and unit tell what an ambiguous word means
    expect(foodOfIngredient(foods, { name: "peppers", amount: 2, unit: "" }, "en")).toMatchObject({ food: { id: "bell-pepper" }, chosen: false });
  });

  it("treats a chosen food the list does not have as automatic, and follows a merged food's new id", () => {
    expect(foodOfIngredient(foods, { name: "Onion", food: "gone-food" }, "en")).toMatchObject({ food: { id: "onion" }, chosen: false });
    const withAliases = { ...foods, resolveId: (id: string) => (id === "old-onion" ? "onion" : id) };
    expect(foodOfIngredient(withAliases, { name: "Something", food: "old-onion" }, "en")).toMatchObject({ food: { id: "onion" }, chosen: true });
  });

  it("stores a picked food only when the name does not match it anyway", () => {
    expect(foodChoiceFor(foods, { name: "Rote Zwiebel" }, "de", "red-onion")).toBeUndefined();
    expect(foodChoiceFor(foods, { name: "Shallot" }, "en", "red-onion")).toBe("red-onion");
    // The amount and unit count too: two peppers are bell peppers
    expect(foodChoiceFor(foods, { name: "pepper", amount: 2, unit: "" }, "en", "bell-pepper")).toBeUndefined();
    expect(foodChoiceFor(foods, { name: "pepper", amount: 1, unit: "tsp" }, "en", "bell-pepper")).toBe("bell-pepper");
  });

  it("sets or removes an ingredient's food", () => {
    const chosen: { name: string; food?: string } = { name: "Onion", food: "garlic" };
    expect(withFood(chosen, undefined)).toEqual({ name: "Onion" });
    expect(withFood({ ...chosen, food: undefined }, "none")).toEqual({ name: "Onion", food: "none" });
  });

  it("lists the named ingredients without a food that are not set to no food", () => {
    const ingredients = [{ name: "Onion" }, { name: "Mystery herb" }, { name: "Water", food: "none" }, { name: "  " }, { name: "Grandma's mix", food: "garlic" }];
    expect(unlinkedIngredientsOf(foods, { language: "en", ingredientCategories: [{ ingredients }] }).map((ingredient) => ingredient.name)).toEqual(["Mystery herb"]);
  });
});

describe("what a chosen food becomes when the name changes", () => {
  it.each([
    // [food, before, after, expected]
    [undefined, "Onion", "Onions", undefined],
    ["red-onion", "Red onion", "Red onion, chopped", "red-onion"],
    ["red-onion", "Red onion", "Red onions", "red-onion"],
    ["red-onion", "Red onion, chopped", "Red onion, chop", "red-onion"],
    ["red-onion", "Red onion", "Rote Zwiebel", "red-onion"],
    ["red-onion", "Red onion", "Red oni", undefined],
    ["red-onion", "Red onion", "", undefined],
    ["red-onion", "Red onion", "Shallot", undefined],
    // Chosen for a name that never mentioned it: stays while the name only grows
    ["red-onion", "Zwiebelchen", "Zwiebelchen, fein", "red-onion"],
    ["red-onion", "Zwiebelchen", "Zwiebelche", undefined],
    // "No food" stays while the name only grows
    ["none", "pepper", "pepper, ground", "none"],
    ["none", "Onion", "Onion from the garden", "none"],
    ["none", "Onion", "Onio", undefined],
    ["none", "Onion", "Garlic", undefined],
    ["none", "Onion", "  ", undefined],
  ])("%s for %j -> %j is %s", (food, before, after, expected) => {
    expect(foodAfterRename(food, before, after, matcher)).toBe(expected);
  });
});

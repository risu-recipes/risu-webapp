import type { FoodContent } from "./contents";
import { describe, expect, it } from "vitest";
import { createContentReader } from "./contentReader";
import { createFoodMatcher } from "./matcher";
import { testAmbiguous, testFoods, testHints } from "./testFoods";

const contains: Record<string, FoodContent[]> = {
  "almond": ["nuts"],
  "bread": ["gluten"],
  "butter": ["milk"],
  "bell-pepper": ["celery"],
  "black-pepper": ["celery", "mustard"],
  "cheese": ["milk"],
  "chicken": ["meat"],
  "egg": ["egg"],
  "flour": ["gluten"],
  "heavy-cream": ["milk"],
  "milk": ["milk"],
  "pasta": ["gluten"],
  "walnut": ["nuts"],
};
const { indexes } = createFoodMatcher(testFoods, testAmbiguous, testHints);
const read = createContentReader(indexes, (id) => contains[id] ?? null);

describe("createContentReader", () => {
  it.each<[name: string, language: string, expected: FoodContent[]]>([
    ["2 slices walnut bread", "en", ["gluten", "nuts"]],
    ["bread (with walnuts)", "en", ["gluten", "nuts"]],
    ["pasta, buttered with butter", "en", ["gluten", "milk"]],
    ["almonds or walnuts", "en", ["nuts"]],
    ["Walnussbrot", "de", ["gluten", "nuts"]],
    ["Brot mit Butter", "en", ["gluten", "milk"]],
  ])("finds every food in %j (%s)", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it("takes a longer name for a food of its own", () => {
    expect(read("coconut milk", "en")).toEqual([]);
    expect(read("coconutmilk", "en")).toEqual([]);
    expect(read("Kokosmilch", "de")).toEqual([]);
  });

  it("finds nothing in what no food explains, or in a food not checked yet", () => {
    expect(read("cookie spread", "en")).toEqual([]);
    expect(read("onion", "en")).toEqual([]);
    expect(read("", "en")).toEqual([]);
  });

  it("counts of a word with several meanings what they share, however it is measured", () => {
    expect(read("pepper", "en")).toEqual(["celery"]);
    expect(read("cream", "en")).toEqual([]);
  });

  it.each<[name: string, language: string, expected: FoodContent[]]>([
    ["vegan butter", "en", []],
    ["butter (vegan)", "en", []],
    ["plant-based milk", "en", []],
    ["gluten-free bread with walnuts", "en", ["nuts"]],
    ["glutenfree flour", "en", []],
    ["flour, gluten-free", "en", []],
    ["glutenfreies Mehl", "de", []],
    ["vegane Butter", "de", []],
    ["Nudeln ohne Ei", "de", ["gluten"]],
    ["vegan butter or milk", "en", ["milk"]],
    ["vegetarian bread with cheese and chicken", "en", ["gluten", "meat", "milk"]],
  ])("takes %j (%s) at its word", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it("does not take a word of the recipe's language for a food in another", () => {
    const foods = [...testFoods, { id: "beef", names: { de: { name: "Rind", plural: "Rinder", spellings: [] } } }];
    const readMeat = createContentReader(createFoodMatcher(foods).indexes, (id) => (id === "beef" ? ["meat"] : null));
    expect(readMeat("lemon rind", "en")).toEqual([]);
    expect(readMeat("Rinde", "de")).toEqual([]);
    expect(readMeat("Rind", "de")).toEqual(["meat"]);
  });

  it("puts a chosen food in the place of the matched one, and still counts the others", () => {
    expect(read("walnut bread", "en", { matched: "bread", chosen: "onion" })).toEqual(["nuts"]);
    expect(read("vegan bread", "en", { matched: "bread", chosen: "butter" })).toEqual([]);
    expect(read("spread", "en", { matched: undefined, chosen: "butter" })).toEqual(["milk"]);
  });
});

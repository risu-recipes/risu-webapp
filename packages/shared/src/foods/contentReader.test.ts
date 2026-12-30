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
    ["flour (vegan and gluten-free)", "en", []],
    ["vegan and gluten-free pasta", "en", []],
    ["gluten-free and vegan pasta", "en", []],
    ["glutenfreie und vegane Nudeln", "de", []],
    ["non-dairy milk", "en", []],
    ["vegetarian bread with cheese and chicken", "en", ["gluten", "meat", "milk"]],
  ])("takes %j (%s) at its word", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it.each<[name: string, language: string, expected: FoodContent[]]>([
    ["milk (dairy or plant-based)", "en", ["milk"]],
    ["milk (non-vegan)", "en", ["milk"]],
    ["milk (vegan if you like)", "en", ["milk"]],
    ["bread (gluten-free if needed)", "en", ["gluten"]],
    ["butter, not vegan", "en", ["milk"]],
    ["chicken (or vegetarian substitute)", "en", ["meat"]],
    ["cheese (omit for vegan)", "en", ["milk"]],
    ["eggs (vegan: use flax)", "en", ["egg"]],
    ["regular or gluten-free pasta", "en", ["gluten"]],
    ["bread, butter (vegan)", "en", ["gluten"]],
    ["Mehl (glutenfrei, wenn nötig)", "de", ["gluten"]],
    ["Butter (vegan oder normal)", "de", ["milk"]],
    ["Butter (oder vegan)", "de", ["milk"]],
    ["Käse (für vegan weglassen)", "de", ["milk"]],
    ["Butter, nicht vegan", "de", ["milk"]],
  ])("does not take %j (%s) for a promise", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it.each<[name: string, language: string, expected: FoodContent[]]>([
    ["pasta without egg with cheese", "en", ["gluten", "milk"]],
    ["cheese bread without flour with milk", "en", ["milk"]],
    ["Hähnchen ohne Haut mit Butter", "de", ["meat", "milk"]],
    ["Nudeln ohne Ei und Milch", "de", ["gluten"]],
    ["pasta without gluten", "en", []],
    ["Nudeln ohne Gluten", "de", []],
  ])("leaves out of %j (%s) what comes after \"without\"", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it.each<[name: string, language: string, expected: FoodContent[]]>([
    ["egg replacer", "en", []],
    ["milk alternative", "en", []],
    ["Eiersatz", "de", []],
    ["Käse-Ersatz", "de", []],
    ["Milchalternative", "de", []],
    ["Pflanzenmilch", "de", []],
    ["Sojakäse", "de", ["soy"]],
    ["cocoa butter", "en", []],
    ["Kakaobutter", "de", []],
    ["Maismehl", "de", []],
    ["Weizenkuchen", "de", ["gluten"]],
    ["rye", "en", ["gluten"]],
  ])("knows that %j (%s) is not what it sounds like, or a general word", (name, language, expected) => {
    expect(read(name, language)).toEqual(expected);
  });

  it("takes only words of the recipe's language apart", () => {
    expect(read("butterflied steak", "en")).toEqual([]);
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
    expect(read("Zwiebelbrot", "de", { matched: undefined, chosen: "onion" })).toEqual([]);
  });
});

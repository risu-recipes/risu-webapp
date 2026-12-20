import { describe, expect, it } from "bun:test";
import { parseIngredient } from "./ingredients";

describe("parseIngredient", () => {
  it.each([
    ["200 g flour", { name: "flour", amount: 200, unit: "g" }],
    ["200g flour", { name: "flour", amount: 200, unit: "g" }],
    ["1 1/2 cups milk", { name: "milk", amount: 1.5, unit: "cup" }],
    ["1\u00BD cups milk", { name: "milk", amount: 1.5, unit: "cup" }],
    ["\u00BD tsp salt", { name: "salt", amount: 0.5, unit: "tsp" }],
    ["1/4 cup oil", { name: "oil", amount: 0.25, unit: "cup" }],
    ["2.5 dl cream", { name: "cream", amount: 2.5, unit: "dl" }],
    ["2,5 dl Sahne", { name: "Sahne", amount: 2.5, unit: "dl" }],
    ["2-3 tbsp. honey", { name: "honey", amount: 2, unit: "tbsp" }],
    ["2 to 3 cloves garlic", { name: "garlic", amount: 2, unit: "clove" }],
    ["1 EL \u00D6l", { name: "\u00D6l", amount: 1, unit: "tbsp" }],
    ["1 cup of sugar", { name: "sugar", amount: 1, unit: "cup" }],
    ["2 fl oz rum", { name: "rum", amount: 2, unit: "floz" }],
    ["2 large eggs", { name: "large eggs", amount: 2, unit: "" }],
    ["3 eggs", { name: "eggs", amount: 3, unit: "" }],
  ])("splits %p", (text, expected) => {
    expect(parseIngredient(text)).toEqual(expected);
  });

  it("moves what follows the first comma into info", () => {
    expect(parseIngredient("1 onion, finely chopped")).toEqual({ name: "onion", amount: 1, unit: "", info: "finely chopped" });
    expect(parseIngredient("1 can (14 oz, drained) beans")).toEqual({ name: "(14 oz, drained) beans", amount: 1, unit: "can" });
  });

  it("keeps the whole text as the name when there is no leading amount", () => {
    expect(parseIngredient("Salt to taste")).toEqual({ name: "Salt to taste", amount: 0, unit: "" });
    expect(parseIngredient("Pinch of salt")).toEqual({ name: "Pinch of salt", amount: 0, unit: "" });
    expect(parseIngredient("a handful of basil, torn")).toEqual({ name: "a handful of basil, torn", amount: 0, unit: "" });
  });

  it("keeps the whole text when only an amount and a unit are there", () => {
    expect(parseIngredient("2 cups")).toEqual({ name: "2 cups", amount: 0, unit: "" });
  });

  it("strips tags and decodes entities", () => {
    expect(parseIngredient("<b>100 g</b> Mehl &amp; Zucker")).toEqual({ name: "Mehl & Zucker", amount: 100, unit: "g" });
  });
});

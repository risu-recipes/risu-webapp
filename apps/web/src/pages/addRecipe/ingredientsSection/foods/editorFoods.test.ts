import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import { foodIndexOf } from "@risu/shared/foods/linkRules";
import { testAmbiguous, testFoods, testHints } from "@risu/shared/foods/testFoods";
import { describe, expect, it } from "vitest";
import { i18n } from "../../../../i18n/i18n";
import { foodLabel, linkOf, maxSuggestions, sheetOptionsFor, suggestionsFor } from "./editorFoods";

const parents: Record<string, string> = { "red-onion": "onion", "spring-onion": "onion" };
const entries: FoodNameEntry[] = testFoods.map((food) => ({ ...food, parent: parents[food.id] ?? null, image: null, aisle: "other", uses: food.id === "spring-onion" ? 9 : 0 }));
const foods = foodIndexOf({ foods: entries, ambiguous: testAmbiguous, hints: testHints });
const ids = (list: { food: { id: string } }[]) => list.map(({ food }) => food.id);

describe("editorFoods", () => {
  it("tells how an ingredient is linked", () => {
    expect(linkOf(foods, { name: "2 red onions" }, "en")).toMatchObject({ kind: "matched", food: { id: "red-onion" } });
    expect(linkOf(foods, { name: "Red onion", food: "garlic" }, "en")).toMatchObject({ kind: "chosen", food: { id: "garlic" } });
    expect(linkOf(foods, { name: "Red onion", food: "none" }, "en")).toEqual({ kind: "none" });
    expect(linkOf(foods, { name: "A splash of love" }, "en")).toEqual({ kind: "unlinked" });
    // A name with more than one meaning stays unlinked, unless the amount and unit tell which one
    expect(linkOf(foods, { name: "cream" }, "en")).toEqual({ kind: "unlinked" });
    expect(linkOf(foods, { name: "pepper", amount: 100, unit: "g" }, "en")).toEqual({ kind: "unlinked" });
    expect(linkOf(foods, { name: "pepper" }, "en")).toMatchObject({ kind: "matched", food: { id: "black-pepper" } });
    expect(linkOf(foods, { name: "pepper", amount: 1, unit: "tsp" }, "en")).toMatchObject({ kind: "matched", food: { id: "black-pepper" } });
    expect(linkOf(foods, { name: "peppers", amount: 2, unit: "" }, "en")).toMatchObject({ kind: "matched", food: { id: "bell-pepper" } });
    // A chosen food the list no longer has counts as automatic, like on the server
    expect(linkOf(foods, { name: "Red onion", food: "gone-food" }, "en")).toMatchObject({ kind: "matched", food: { id: "red-onion" } });
    // Without the list nothing is linked, but "No food" still shows
    expect(linkOf(null, { name: "Red onion" }, "en")).toEqual({ kind: "unlinked" });
    expect(linkOf(null, { name: "Red onion", food: "none" }, "en")).toEqual({ kind: "none" });
  });

  it("labels the link by its food, as none, or as a food to choose", () => {
    const t = i18n.getFixedT("en", "editor");
    // The food is named in the recipe's language
    expect(foodLabel(linkOf(foods, { name: "Zwiebel" }, "de"), "de", t)).toBe("Food: Zwiebel");
    expect(foodLabel({ kind: "none" }, "en", t)).toBe("Food: none");
    expect(foodLabel({ kind: "unlinked" }, "en", t)).toBe("Choose food");
  });

  it("suggests at most six foods, most used first within a tier, and none once a food is chosen", () => {
    const suggestions = suggestionsFor(foods, { name: "oni" }, "en");
    expect(suggestions.length).toBeLessThanOrEqual(maxSuggestions);
    expect(ids(suggestions).slice(0, 2)).toEqual(["onion", "onion-powder"]);
    expect(ids(suggestions)).toContain("spring-onion");
    expect(suggestionsFor(foods, { name: "oni", food: "garlic" }, "en")).toEqual([]);
    expect(suggestionsFor(foods, { name: "oni", food: "none" }, "en")).toEqual([]);
    expect(suggestionsFor(null, { name: "oni" }, "en")).toEqual([]);
    expect(ids(suggestionsFor(foods, { name: "zwieb" }, "de")).slice(0, 2)).toEqual(["onion", "onion-powder"]);
  });

  it("offers the current food, then its family, then what the name suggests", () => {
    const current = foods.byId.get("red-onion")!;
    const options = ids(sheetOptionsFor(foods, { name: "Red onion" }, "en", current));
    expect(options[0]).toBe("red-onion");
    expect(options[1]).toBe("onion");
    expect(options).toContain("spring-onion");
    expect(options.length).toBeLessThanOrEqual(6);
    // Without a current food: the foods the words of the name find ("pepper" has more than one meaning)
    expect(ids(sheetOptionsFor(foods, { name: "pepper" }, "en", null))).toContain("black-pepper");
  });
});

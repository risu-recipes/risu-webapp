import type { ShoppingItem, ShoppingList } from "@risu/shared/shopping";
import { mergeItems } from "@risu/shared/shoppingMerge";
import { describe, expect, it } from "vitest";
import { lineRecipeTitles, shoppingSections } from "./shoppingSections";

const item = (id: string, name: string, patch: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id,
  listRecipeId: "g1",
  ingredientId: null,
  name,
  amount: 100,
  unit: "g",
  scales: true,
  checked: false,
  position: 0,
  food: null,
  ...patch,
});

const group = (id: string, title: string, multiplier: number, items: ShoppingItem[]) => ({
  id,
  recipeId: `r-${id}`,
  outsideRef: null,
  recipeTitle: title,
  amountMultiplier: multiplier,
  amountsTo: { amount: 2, unit: "servings" },
  position: 0,
  addedAt: "",
  partial: false,
  items,
});

const list: ShoppingList = {
  id: "l",
  version: 1,
  household: null,
  recipes: [
    group("g1", "Cake", 2, [item("a", "Flour"), item("b", "Sugar", { checked: true })]),
    group("g2", "Bread", 1, [item("c", "flour", { listRecipeId: "g2", amount: 300 })]),
  ],
  manual: [item("m1", "Milk", { listRecipeId: null, amount: 2, unit: "l" }), item("m2", "Soap", { listRecipeId: null, amount: null, unit: "", checked: true })],
};
const merged = mergeItems(list);

describe("shoppingSections", () => {
  it("keeps the groups of the recipes view, with their open items", () => {
    const sections = shoppingSections(list, merged, "recipes");
    expect(sections.recipes.map((g) => [g.id, g.items.map((i) => i.id)])).toEqual([["g1", ["a"]], ["g2", ["c"]]]);
    expect(sections.aisles).toEqual([]);
    expect(sections.manual.map((line) => line.name)).toEqual(["Milk"]);
  });

  it("gives the checked rows scaled amounts, with the ticked manual items", () => {
    const { checked } = shoppingSections(list, merged, "recipes");
    expect(checked.map((row) => [row.name, row.amount, row.manual, row.itemIds])).toEqual([
      ["Sugar", 200, false, ["b"]],
      ["Soap", null, true, ["m2"]],
    ]);
  });

  it("shows merged lines by aisle instead of groups in the merged view, with the open manual items among them", () => {
    const sections = shoppingSections(list, merged, "merged");
    expect(sections.recipes).toEqual([]);
    expect(sections.manual).toEqual([]);
    expect(sections.aisles.map(({ aisle, lines }) => [aisle, lines.map((line) => [line.name, line.amount, line.itemIds])])).toEqual([
      ["other", [["Flour", 500, ["a", "c"]], ["Milk", 2, ["m1"]]]],
    ]);
    expect(sections.checked.map((row) => row.name)).toEqual(["Sugar", "Soap"]);
  });

  it("sorts lines into the aisles of their foods", () => {
    const milk = { id: "milk", aisle: "dairy" as const, names: { en: { name: "Milk", plural: "Milk" }, de: { name: "Milch", plural: "Milch" } } };
    const withMilk = { ...list, manual: list.manual.map((manual) => (manual.name === "Milk" ? { ...manual, food: milk } : manual)) };
    const sections = shoppingSections(withMilk, mergeItems(withMilk), "merged");
    expect(sections.aisles.map(({ aisle, lines }) => [aisle, lines.map((line) => line.name)])).toEqual([
      ["dairy", ["Milk"]],
      ["other", ["Flour"]],
    ]);
  });

  it("is empty without a list", () => {
    expect(shoppingSections(null, mergeItems({ recipes: [], manual: [] }), "recipes")).toEqual({ manual: [], recipes: [], aisles: [], checked: [] });
  });
});

describe("lineRecipeTitles", () => {
  it("lists each recipe once and leaves manual items out", () => {
    const [flour] = merged.lines;
    expect(lineRecipeTitles(flour)).toEqual(["Cake", "Bread"]);
    expect(lineRecipeTitles(merged.manual[0])).toEqual([]);
  });
});

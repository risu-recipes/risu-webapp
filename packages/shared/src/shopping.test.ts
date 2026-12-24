import type { FoodAisle } from "./foods/foodData";
import type { ShoppingFood, ShoppingItem, ShoppingRecipeGroup } from "./shopping";
import { addRecipeSchema, linesByAisle, manualItemPatchSchema, manualItemSchema, mergeItems, scaledAmount } from "./shopping";

let counter = 0;

function item(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
  counter += 1;
  return { id: `i${counter}`, listRecipeId: null, ingredientId: null, name: "Flour", amount: 100, unit: "g", scales: true, checked: false, position: 0, food: null, ...overrides };
}

function shoppingFood(id: string, aisle: FoodAisle, en: [string, string], de: [string, string] = en): ShoppingFood {
  return { id, aisle, names: { en: { name: en[0], plural: en[1] }, de: { name: de[0], plural: de[1] } } };
}

function group(title: string, items: ShoppingItem[], amountMultiplier = 1): ShoppingRecipeGroup {
  counter += 1;
  return { id: `g${counter}`, recipeId: `r${counter}`, recipeTitle: title, amountMultiplier, amountsTo: { amount: 4, unit: "servings" }, position: 0, addedAt: "2026-01-01T00:00:00.000Z", partial: false, items };
}

describe("scaledAmount", () => {
  it("scales amounts that scale and keeps the others", () => {
    expect(scaledAmount({ amount: 100, scales: true }, 2)).toBe(200);
    expect(scaledAmount({ amount: 1, scales: false }, 3)).toBe(1);
  });

  it("keeps a missing amount missing", () => {
    expect(scaledAmount({ amount: null, scales: true }, 2)).toBeNull();
  });

  it("does not show float noise", () => {
    expect(scaledAmount({ amount: 0.1, scales: true }, 3)).toBe(0.3);
  });
});

describe("mergeItems", () => {
  it("adds up the same ingredient with the same unit", () => {
    const list = { recipes: [group("Bread", [item({ amount: 200 })]), group("Cake", [item({ amount: 300 })])], manual: [] };
    const { lines } = mergeItems(list);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ name: "Flour", amount: 500, unit: "g", checked: false });
    expect(lines[0].parts.map((part) => [part.recipeTitle, part.amount])).toEqual([["Bread", 200], ["Cake", 300]]);
  });

  it("adds g and kg, and ml and l, showing the big unit from 1000", () => {
    const grams = mergeItems({ recipes: [group("A", [item({ amount: 500 })]), group("B", [item({ amount: 1, unit: "kg" })])], manual: [] });
    expect(grams.lines[0]).toMatchObject({ amount: 1.5, unit: "kg" });
    const small = mergeItems({ recipes: [group("A", [item({ name: "Milk", amount: 200, unit: "ml" })]), group("B", [item({ name: "Milk", amount: 0.3, unit: "L" })])], manual: [] });
    expect(small.lines[0]).toMatchObject({ amount: 500, unit: "ml" });
  });

  it("lists the amounts of units that do not add up side by side on one line", () => {
    const list = { recipes: [group("A", [item({ amount: 200 })]), group("B", [item({ amount: 1, unit: "cup" })]), group("C", [item({ amount: 100, unit: "ml" }), item({ amount: 50 })])], manual: [] };
    const { lines } = mergeItems(list);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amount: 250, unit: "g" });
    expect(lines[0].more.map((more) => [more.amount, more.unit])).toEqual([[1, "cup"], [100, "ml"]]);
    expect(lines[0].itemIds).toHaveLength(4);
  });

  it("compares names and units without case and extra spaces", () => {
    const list = { recipes: [group("A", [item({ name: "Olive  Oil", amount: 2, unit: "tbsp" })]), group("B", [item({ name: " olive oil ", amount: 1, unit: "Tbsp" })])], manual: [] };
    const { lines } = mergeItems(list);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amount: 3, unit: "tbsp" });
  });

  it("uses each recipe's servings, and not for amounts that do not scale", () => {
    const list = {
      recipes: [group("A", [item({ amount: 100 })], 2), group("B", [item({ amount: 100 })], 3), group("C", [item({ amount: 50, scales: false })], 4)],
      manual: [],
    };
    expect(mergeItems(list).lines[0].amount).toBe(550);
  });

  it("shows the amount, not to taste, when only some items have one", () => {
    const list = { recipes: [group("A", [item({ name: "Salt", amount: null, unit: "" })]), group("B", [item({ name: "Salt", amount: 1, unit: "tsp" })]), group("C", [item({ name: "Salt", amount: null, unit: "" })])], manual: [] };
    const { lines } = mergeItems(list);
    expect(lines.map((line) => [line.amount, line.unit, line.more, line.parts.length])).toEqual([[1, "tsp", [], 3]]);
    const tasted = mergeItems({ recipes: [group("A", [item({ name: "Salt", amount: null, unit: "" })]), group("B", [item({ name: "Salt", amount: null, unit: "" })])], manual: [] });
    expect(tasted.lines.map((line) => [line.amount, line.parts.length])).toEqual([[null, 2]]);
  });

  it("keeps checked and open items on separate lines, each with its own item ids", () => {
    const open = item({ amount: 200 });
    const done = item({ amount: 300, checked: true });
    const open2 = item({ amount: 100 });
    const { lines } = mergeItems({ recipes: [group("A", [open, done]), group("B", [open2])], manual: [] });
    expect(lines.map((line) => [line.amount, line.checked, line.itemIds])).toEqual([[300, false, [open.id, open2.id]], [300, true, [done.id]]]);
  });

  it("never merges manual items, with recipe items or each other", () => {
    const first = item({ name: "Flour", amount: null, unit: "" });
    const second = item({ name: "Flour", amount: null, unit: "" });
    const { lines, manual } = mergeItems({ recipes: [group("A", [item()])], manual: [first, second] });
    expect(lines).toHaveLength(1);
    expect(manual.map((line) => [line.itemIds, line.manual])).toEqual([[[first.id], true], [[second.id], true]]);
  });

  it("merges the units of a family, in the unit that fits the total's size", () => {
    const merge = (a: Partial<ShoppingItem>, b: Partial<ShoppingItem>) => mergeItems({ recipes: [group("A", [item(a)]), group("B", [item(b)])], manual: [] }).lines;
    expect(merge({ amount: 5, unit: "cl" }, { amount: 1, unit: "dl" })[0]).toMatchObject({ amount: 150, unit: "ml", converted: true });
    expect(merge({ amount: 600, unit: "g" }, { amount: 600, unit: "g" })[0]).toMatchObject({ amount: 1.2, unit: "kg" });
    expect(merge({ amount: 1, unit: "lb" }, { amount: 8, unit: "oz" })[0]).toMatchObject({ amount: 1.5, unit: "lb" });
    expect(merge({ amount: 1, unit: "tbsp" }, { amount: 3, unit: "tsp" })[0]).toMatchObject({ amount: 2, unit: "tbsp" });
    expect(merge({ amount: 1, unit: "cup" }, { amount: 4, unit: "fl oz" })[0]).toMatchObject({ amount: 1.5, unit: "cup" });
    expect(merge({ amount: 2, unit: "tsp" }, { amount: 1, unit: "tsp" })[0]).toMatchObject({ amount: 1, unit: "tbsp" });
    expect(merge({ amount: 0.25, unit: "kg" }, { amount: 0.25, unit: "kg" })[0]).toMatchObject({ amount: 500, unit: "g" });
  });

  it("does not mix systems or spoons with cups in the original view", () => {
    const list = { recipes: [group("A", [item({ amount: 1, unit: "lb" })]), group("B", [item({ amount: 200 })]), group("C", [item({ amount: 1, unit: "tbsp" })]), group("D", [item({ amount: 1, unit: "cup" })])], manual: [] };
    const { lines } = mergeItems(list);
    expect([lines[0], ...lines[0].more].map((amount) => amount.unit)).toEqual(["lb", "g", "tbsp", "cup"]);
  });

  it("merges counted units under any spelling", () => {
    const list = { recipes: [group("A", [item({ name: "Garlic", amount: 1, unit: "clove" })]), group("B", [item({ name: "Garlic", amount: 2, unit: "Zehen" })])], manual: [] };
    expect(mergeItems(list).lines[0]).toMatchObject({ amount: 3, unit: "clove" });
  });
});

describe("mergeItems with a units setting", () => {
  const mixed = { recipes: [group("A", [item({ amount: 1, unit: "lb" })]), group("B", [item({ amount: 200 })])], manual: [] };

  it("merges pounds and grams in metric", () => {
    const { lines } = mergeItems(mixed, { units: "metric" });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amount: 655, unit: "g" });
    expect(lines[0].parts.map((part) => [part.amount, part.unit])).toEqual([[1, "lb"], [200, "g"]]);
  });

  it("merges pounds and grams in imperial", () => {
    expect(mergeItems(mixed, { units: "imperial" }).lines[0]).toMatchObject({ amount: 1.5, unit: "lb" });
  });

  it("converts single items and leaves what cannot convert as written", () => {
    const list = {
      recipes: [group("A", [item({ name: "Milk", amount: 2, unit: "cups" }), item({ name: "Oil", amount: 2, unit: "EL" }), item({ name: "Salt", amount: 1, unit: "Prise" }), item({ name: "Eggs", amount: 3, unit: "" }), item({ name: "Rice", amount: 200, unit: "g" })])],
      manual: [],
    };
    const lines = mergeItems(list, { units: "metric" }).lines.map((line) => [line.name, line.amount, line.unit]);
    expect(lines).toEqual([["Milk", 475, "ml"], ["Oil", 2, "EL"], ["Salt", 1, "Prise"], ["Eggs", 3, ""], ["Rice", 200, "g"]]);
  });

  it("keeps whole grams in sums of amounts already in the view", () => {
    const list = { recipes: [group("A", [item({ amount: 123 })]), group("B", [item({ amount: 1 })])], manual: [] };
    expect(mergeItems(list, { units: "metric" }).lines[0]).toMatchObject({ amount: 124, unit: "g" });
  });

  it("picks the unit of a single item by size when its servings changed, and keeps it as written otherwise", () => {
    const scaled = { recipes: [group("A", [item({ amount: 750 }), item({ name: "Salt", amount: 750, scales: false })], 2)], manual: [] };
    expect(mergeItems(scaled).lines.map((line) => [line.amount, line.unit, line.converted])).toEqual([[1.5, "kg", true], [750, "g", false]]);
    const written = { recipes: [group("A", [item({ amount: 1500 })])], manual: [] };
    expect(mergeItems(written, { units: "metric" }).lines[0]).toMatchObject({ amount: 1500, unit: "g", converted: false });
  });

  it("merges spoons only with spoons, and manual items stay as typed", () => {
    const list = { recipes: [group("A", [item({ name: "Oil", amount: 1, unit: "tbsp" })]), group("B", [item({ name: "Oil", amount: 100, unit: "ml" })])], manual: [item({ name: "Flour", amount: 1, unit: "lb" })] };
    const merged = mergeItems(list, { units: "metric" });
    expect(merged.lines).toHaveLength(1);
    expect(merged.lines[0]).toMatchObject({ amount: 1, unit: "tbsp", more: [{ amount: 100, unit: "ml" }] });
    expect(merged.manual[0]).toMatchObject({ amount: 1, unit: "lb" });
  });

  it("shows merged zero amounts as zero, not as the smallest fraction", () => {
    const list = { recipes: [group("A", [item({ amount: 0, unit: "lb" })]), group("B", [item({ amount: 0 })])], manual: [] };
    expect(mergeItems(list, { units: "imperial" }).lines[0]).toMatchObject({ amount: 0 });
    expect(mergeItems(list, { units: "metric" }).lines[0]).toMatchObject({ amount: 0 });
  });

  it("keeps checked lines apart in converted views too", () => {
    const list = { recipes: [group("A", [item({ amount: 1, unit: "lb", checked: true })]), group("B", [item({ amount: 200 })])], manual: [] };
    expect(mergeItems(list, { units: "metric" }).lines.map((line) => [line.checked, line.unit])).toEqual([[true, "g"], [false, "g"]]);
  });
});

describe("mergeItems by food", () => {
  const foods: Record<string, ShoppingFood> = {
    "onion": shoppingFood("onion", "produce", ["Onion", "Onions"], ["Zwiebel", "Zwiebeln"]),
    "red-onion": shoppingFood("red-onion", "produce", ["Red onion", "Red onions"]),
    "garlic": shoppingFood("garlic", "produce", ["Garlic", "Garlic"]),
    "milk": shoppingFood("milk", "dairy", ["Milk", "Milk"]),
  };
  // Stands in for the server's food of each item: the first word, lower case
  const foodItem = (overrides: Partial<ShoppingItem>) => {
    const made = item(overrides);
    return { ...made, food: foods[made.name.toLowerCase().split(/[ ,]/)[0]] ?? null };
  };

  it("puts items of the same food on one line, named after the food, and other foods on their own", () => {
    const list = {
      recipes: [group("Curry", [foodItem({ name: "onion", amount: 1, unit: "" }), foodItem({ name: "red-onion", amount: 2, unit: "" })]), group("Chili", [foodItem({ name: "Onion, diced", amount: 2, unit: "" })])],
      manual: [],
    };
    const { lines } = mergeItems(list);
    expect(lines.map((line) => [line.name, line.amount, line.food?.id, line.parts.map((part) => part.recipeTitle)])).toEqual([
      ["Onions", 3, "onion", ["Curry", "Chili"]],
      ["Red onions", 2, "red-onion", ["Curry"]],
    ]);
  });

  it("uses the plural only for more than one whole thing", () => {
    const merge = (...items: Partial<ShoppingItem>[]) => mergeItems({ recipes: [group("A", items.map((patch) => foodItem({ name: "onion", ...patch })))], manual: [] }).lines[0].name;
    expect(merge({ amount: 1, unit: "" })).toBe("Onion");
    expect(merge({ amount: 0.5, unit: "" }, { amount: 0.5, unit: "" })).toBe("Onion");
    expect(merge({ amount: 3, unit: "pcs" })).toBe("Onions");
    expect(merge({ amount: 500, unit: "g" })).toBe("Onion");
    expect(merge({ amount: null, unit: "" })).toBe("Onion");
    expect(merge({ amount: 200, unit: "g" }, { amount: 2, unit: "" })).toBe("Onions");
  });

  it("adds the amounts of one food up with the unit rules, and lists the rest", () => {
    const list = {
      recipes: [group("A", [foodItem({ name: "garlic", amount: 1, unit: "clove" }), foodItem({ name: "onion", amount: 200, unit: "g" })]), group("B", [foodItem({ name: "garlic", amount: 2, unit: "Zehen" }), foodItem({ name: "onion", amount: 1, unit: "kg" }), foodItem({ name: "onion", amount: 2, unit: "" })])],
      manual: [],
    };
    const { lines } = mergeItems(list);
    expect(lines.map((line) => [line.name, line.amount, line.unit, line.more.map((more) => [more.amount, more.unit])])).toEqual([
      ["Garlic", 3, "clove", []],
      ["Onions", 1.2, "kg", [[2, ""]]],
    ]);
  });

  it("merges items without a food by their name, as before", () => {
    const list = { recipes: [group("A", [foodItem({ name: "Ras el hanout", amount: 1, unit: "tsp" })]), group("B", [foodItem({ name: "ras el  hanout", amount: 1, unit: "tsp" })])], manual: [] };
    expect(mergeItems(list).lines.map((line) => [line.name, line.amount, line.food])).toEqual([["Ras el hanout", 2, null]]);
  });

  it("keeps checked and open items of a food apart", () => {
    const open = foodItem({ name: "onion", amount: 1, unit: "" });
    const done = foodItem({ name: "onion", amount: 1, unit: "", checked: true });
    const { lines } = mergeItems({ recipes: [group("A", [open]), group("B", [done])], manual: [] });
    expect(lines.map((line) => [line.checked, line.itemIds])).toEqual([[false, [open.id]], [true, [done.id]]]);
  });

  it("gives manual items their food but keeps their own name and never merges them", () => {
    const { lines, manual } = mergeItems({ recipes: [group("A", [foodItem({ name: "milk", amount: 200, unit: "ml" })])], manual: [foodItem({ name: "Milk", amount: 2, unit: "l" }), foodItem({ name: "Toilet paper", amount: 1, unit: "pack" })] });
    expect(lines).toHaveLength(1);
    expect(manual.map((line) => [line.name, line.food?.aisle ?? null])).toEqual([["Milk", "dairy"], ["Toilet paper", null]]);
  });

  it("names the foods in the app's language", () => {
    const list = { recipes: [group("A", [foodItem({ name: "onion", amount: 2, unit: "" })])], manual: [] };
    expect(mergeItems(list, { language: "de" }).lines.map((line) => line.name)).toEqual(["Zwiebeln"]);
    expect(mergeItems(list, { language: "fr" }).lines.map((line) => line.name)).toEqual(["Onions"]);
  });
});

describe("linesByAisle", () => {
  // The unit stands in for the aisle of the item's food
  const aisleItem = (overrides: Partial<ShoppingItem>) => {
    const made = item(overrides);
    return { ...made, food: made.unit ? shoppingFood(made.name, made.unit as FoodAisle, [made.name, made.name]) : null };
  };

  it("groups the lines in the order of the shop, with lines without a food under other", () => {
    const list = {
      recipes: [group("A", [aisleItem({ name: "Ice", unit: "frozen" }), aisleItem({ name: "Mystery", unit: "" }), aisleItem({ name: "Cumin", unit: "spices" }), aisleItem({ name: "Basil", unit: "produce" }), aisleItem({ name: "Milk", unit: "dairy" }), aisleItem({ name: "Leek", unit: "produce" })])],
      manual: [],
    };
    const { lines } = mergeItems(list);
    expect(linesByAisle(lines).map(({ aisle, lines: these }) => [aisle, these.map((line) => line.name)])).toEqual([
      ["produce", ["Basil", "Leek"]],
      ["dairy", ["Milk"]],
      ["spices", ["Cumin"]],
      ["frozen", ["Ice"]],
      ["other", ["Mystery"]],
    ]);
  });

  it("leaves out empty aisles", () => {
    expect(linesByAisle([])).toEqual([]);
  });
});

describe("input schemas", () => {
  it("defaults the multiplier to 1 and rejects unusable ones", () => {
    expect(addRecipeSchema.parse({ recipeId: "r" }).amountMultiplier).toBe(1);
    expect(addRecipeSchema.safeParse({ recipeId: "r", amountMultiplier: 0 }).success).toBe(false);
    expect(addRecipeSchema.safeParse({ recipeId: "r", amountMultiplier: -2 }).success).toBe(false);
  });

  it("takes a manual item with just a name", () => {
    expect(manualItemSchema.parse({ name: " Milk " })).toEqual({ name: "Milk", amount: null, unit: "" });
    expect(manualItemSchema.safeParse({ name: " " }).success).toBe(false);
  });

  it("needs a field to change", () => {
    expect(manualItemPatchSchema.safeParse({}).success).toBe(false);
    expect(manualItemPatchSchema.parse({ amount: 2 })).toEqual({ amount: 2 });
  });
});

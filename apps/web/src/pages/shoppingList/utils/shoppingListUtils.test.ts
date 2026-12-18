import type { ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { describe, expect, it } from "vitest";
import {
  countCheckedItems,
  countOpenItems,
  getAddButtonState,
  newerList,
  splitGroups,
  withGroupMultiplier,
  withItemsChecked,
} from "./shoppingListUtils";

const item = (id: string, checked = false, listRecipeId: string | null = "g1") => ({
  id,
  listRecipeId,
  ingredientId: null,
  name: id,
  amount: 1,
  unit: "",
  scales: true,
  checked,
  position: 0,
});

function makeList(version = 1): ShoppingList {
  const group = (id: string, items: ReturnType<typeof item>[]): ShoppingRecipeGroup => ({
    id,
    recipeId: `recipe-${id}`,
    recipeTitle: id,
    amountMultiplier: 1,
    amountsTo: { amount: 4, unit: "servings" },
    position: 0,
    addedAt: "",
    items,
  });
  return {
    id: "list",
    version,
    household: null,
    recipes: [group("g1", [item("i1"), item("i2", true)]), group("g2", [item("i3")])],
    manual: [],
  };
}

describe("newerList", () => {
  it("keeps the list with the higher version", () => {
    expect(newerList(makeList(3), makeList(2))?.version).toBe(3);
    expect(newerList(makeList(2), makeList(3))?.version).toBe(3);
  });

  it("prefers the latest list at the same version", () => {
    const held = makeList(2);
    const latest = withItemsChecked(held, ["i1"], true);
    expect(newerList(held, latest)).toBe(latest);
  });

  it("takes whichever list exists", () => {
    const list = makeList();
    expect(newerList(null, list)).toBe(list);
    expect(newerList(list, null)).toBe(list);
    expect(newerList(null, null)).toBeNull();
  });
});

describe("withItemsChecked", () => {
  it("sets the flag of the named items only", () => {
    const result = withItemsChecked(makeList(), ["i1", "i2"], true);
    expect(result.recipes[0].items.map((i) => i.checked)).toEqual([true, true]);
    expect(result.recipes[1].items[0].checked).toBe(false);
  });

  it("also reaches manual items and does not change the original", () => {
    const list = { ...makeList(), manual: [item("m1", false, null)] };
    expect(withItemsChecked(list, ["m1"], true).manual[0].checked).toBe(true);
    expect(list.manual[0].checked).toBe(false);
  });
});

describe("withGroupMultiplier", () => {
  it("changes the multiplier of one group and not the original", () => {
    const list = makeList();
    const result = withGroupMultiplier(list, "g2", 3);
    expect(result.recipes.map((g) => g.amountMultiplier)).toEqual([1, 3]);
    expect(list.recipes[1].amountMultiplier).toBe(1);
  });
});

describe("splitGroups", () => {
  it("separates open and checked items, leaving out groups without any in a view", () => {
    const { active, checked } = splitGroups(makeList().recipes);
    expect(active.map((g) => [g.id, g.items.map((i) => i.id)])).toEqual([["g1", ["i1"]], ["g2", ["i3"]]]);
    expect(checked.map((g) => [g.id, g.items.map((i) => i.id)])).toEqual([["g1", ["i2"]]]);
  });
});

describe("counting", () => {
  it("counts open and checked items", () => {
    const list = makeList();
    expect(countOpenItems(list)).toBe(2);
    expect(countCheckedItems(list)).toBe(1);
  });

  it("counts manual items too, and nothing without a list", () => {
    const list = { ...makeList(), manual: [item("m1", true, null)] };
    expect(countCheckedItems(list)).toBe(2);
    expect(countOpenItems(null)).toBe(0);
  });
});

describe("getAddButtonState", () => {
  const existing = { amountMultiplier: 1 };
  const base = { userLoggedIn: true, isSaving: false, amountMultiplier: 1 };

  it("asks to log in when logged out, and stays enabled", () => {
    expect(getAddButtonState({ ...base, userLoggedIn: false, existing })).toEqual({
      label: "Log in to add to shopping list",
      isDisabled: false,
    });
  });

  it("offers adding a recipe that is not on the list", () => {
    expect(getAddButtonState({ ...base, existing: undefined })).toEqual({
      label: "Add to shopping list",
      isDisabled: false,
    });
  });

  it("is disabled when the recipe is on the list with the same amount", () => {
    expect(getAddButtonState({ ...base, existing })).toEqual({
      label: "Added to shopping list",
      isDisabled: true,
    });
  });

  it("ignores floating point drift of the multiplier", () => {
    const state = getAddButtonState({ ...base, existing, amountMultiplier: 1 + 1e-9 });
    expect(state.label).toBe("Added to shopping list");
  });

  it("offers an update when the amount changed", () => {
    expect(getAddButtonState({ ...base, existing, amountMultiplier: 2 })).toEqual({
      label: "Update shopping list",
      isDisabled: false,
    });
  });

  it("is disabled while saving", () => {
    expect(getAddButtonState({ ...base, existing: undefined, isSaving: true }).isDisabled).toBe(true);
    expect(getAddButtonState({ ...base, userLoggedIn: false, existing, isSaving: true }).isDisabled).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { addIngredientLine, blankLineOf, neighbourOfIngredient, placeOfIngredient, removeIngredient, saveIngredient } from "./ingredientGroups";

const ingredient = (id: string, name = id) => ({ id, name, amount: 1, unit: "" });
const groups = [{ name: "", ingredients: [ingredient("a"), ingredient("b"), ingredient("c")] }, { name: "Sauce", ingredients: [ingredient("d")] }];
const ids = (list: typeof groups) => list.map((group) => group.ingredients.map(({ id }) => id).join(""));

describe("ingredient groups", () => {
  it("finds where an ingredient stands, a blank line not counted", () => {
    expect(placeOfIngredient(groups, "b")).toEqual({ groupIndex: 0, index: 1, count: 3 });
    expect(placeOfIngredient([{ name: "", ingredients: [ingredient("a"), ingredient("line", "")] }], "a")).toEqual({ groupIndex: 0, index: 0, count: 1 });
    expect(placeOfIngredient(groups, "x")).toBeUndefined();
  });

  it("saves an ingredient, and moves it within its group when asked", () => {
    const saved = saveIngredient(groups, ingredient("a", "Rice"));
    expect(saved[0]!.ingredients[0]!.name).toBe("Rice");
    // The other group stays the same object, so its rows skip rendering
    expect(saved[1]).toBe(groups[1]);
    expect(ids(saveIngredient(groups, ingredient("a"), 2))).toEqual(["bca", "d"]);
    expect(saveIngredient(groups, ingredient("x"))).toBe(groups);
  });

  it("removes an ingredient and names the neighbour for the focus: the next one, else the one before", () => {
    expect(ids(removeIngredient(groups, "b"))).toEqual(["ac", "d"]);
    expect(removeIngredient(groups, "x")).toBe(groups);
    expect(neighbourOfIngredient(groups, "b")).toBe("c");
    expect(neighbourOfIngredient(groups, "c")).toBe("b");
    expect(neighbourOfIngredient(groups, "d")).toBeUndefined();
  });

  it("adds a line at the end of a group and drops one left blank elsewhere", () => {
    const line = ingredient("new", "");
    const withLine = addIngredientLine(groups, 0, line);
    expect(ids(withLine)).toEqual(["abcnew", "d"]);
    expect(withLine[1]).toBe(groups[1]);
    expect(ids(addIngredientLine(withLine, 1, ingredient("next", "")))).toEqual(["abc", "dnext"]);
    expect(addIngredientLine([], 0, line)).toEqual([{ name: "", ingredients: [line] }]);
  });

  it("finds the blank line of a new recipe", () => {
    expect(blankLineOf([{ name: "", ingredients: [ingredient("line", "")] }])).toBe("line");
    expect(blankLineOf(groups)).toBeNull();
    expect(blankLineOf([])).toBeNull();
  });
});

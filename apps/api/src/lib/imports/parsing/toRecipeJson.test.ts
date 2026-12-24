import { describe, expect, it } from "bun:test";
import { yieldOf } from "./toRecipeJson";

describe("yieldOf", () => {
  it.each([
    ["4 servings", 4, "servings"],
    ["Serves 4", 4, "servings"],
    ["Ergibt 12 Muffins", 12, "Muffins"],
    ["für 4 Personen", 4, "Personen"],
    [6, 6, "servings"],
    ["1,5 l", 1.5, "l"],
    // The lower end of a range
    ["4-6 servings", 4, "servings"],
    ["4 to 6 people", 4, "people"],
    ["12 (large)", 12, "large"],
    // The one that says what it is of
    [["4", "4 bowls"], 4, "bowls"],
    [["", "8"], 8, "servings"],
  ])("reads %j", (value, amount, unit) => {
    expect(yieldOf(value)).toEqual({ amount, unit });
  });

  it.each([[undefined], [""], ["a crowd"], ["0 servings"], [{ value: 4 }], [[]]])("finds none in %j", (value) => {
    expect(yieldOf(value)).toEqual({ amount: 0, unit: "" });
  });
});

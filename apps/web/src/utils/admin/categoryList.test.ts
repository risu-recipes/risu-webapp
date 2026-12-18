import { describe, expect, it } from "vitest";
import { sortCategories } from "./categoryList";

describe("sortCategories", () => {
  it("sorts by name without regard to case and does not change the input", () => {
    const input = [{ name: "soup" }, { name: "Dinner" }, { name: "Breakfast" }];
    expect(sortCategories(input).map((c) => c.name)).toEqual(["Breakfast", "Dinner", "soup"]);
    expect(input.map((c) => c.name)).toEqual(["soup", "Dinner", "Breakfast"]);
  });
});

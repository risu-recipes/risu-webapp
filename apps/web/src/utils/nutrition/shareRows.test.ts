import { describe, expect, it } from "vitest";
import { makeCategory } from "../../test/recipeFixtures";
import { shareRows } from "./shareRows";

describe("shareRows", () => {
  it("keeps the categories with a share, the largest first and equal ones by name", () => {
    const rows = shareRows([
      makeCategory({ id: "d", name: "Dessert", mealShare: 10 }),
      makeCategory({ id: "q", name: "Quick & Easy" }),
      makeCategory({ id: "l", name: "lunch", mealShare: 35 }),
      makeCategory({ id: "b", name: "Breakfast", mealShare: 25 }),
      makeCategory({ id: "di", name: "Dinner", mealShare: 35 }),
    ]);
    expect(rows.map((row) => [row.name, row.mealShare])).toEqual([["Dinner", 35], ["lunch", 35], ["Breakfast", 25], ["Dessert", 10]]);
  });

  it("is empty when no category has a share", () => {
    expect(shareRows([makeCategory({ id: "v", name: "Vegan" })])).toEqual([]);
  });
});

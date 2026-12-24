import { describe, expect, it } from "vitest";
import { makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { isStub, shownRating, summaryOf } from "./library";

const stub = { id: "s1", title: "Salad", owner: { id: "u2", username: "anna", displayName: "Anna" }, available: false as const, savedAt: "2026-01-01T00:00:00Z", deletedAt: null };

describe("library", () => {
  it("tells stubs from recipes", () => {
    expect(isStub(stub)).toBe(true);
    expect(isStub(makeOverview())).toBe(false);
  });

  it("shows the own rating on own recipes and the community average on others'", () => {
    const own = makeOverview({ owner: { id: "u1", username: "jan", displayName: "Jan" }, rating: 5, community: { average: 3.5, count: 2, mine: null } });
    const other = makeOverview({ owner: { id: "u2", username: "leo", displayName: "Leo" }, rating: null, community: { average: 4.8, count: 3, mine: 4 } });
    expect(shownRating(own, "u1")).toBe(5);
    expect(shownRating(other, "u1")).toBe(4.8);
    expect(shownRating(other, undefined)).toBe(4.8);
  });

  it("leaves out of a list entry what only the recipe's page shows", () => {
    const { id, title } = makeRecipe();
    const entry = summaryOf(makeRecipe());
    expect(entry).toMatchObject({ id, title });
    for (const field of ["ingredientCategories", "stepCategories", "note", "sources", "ingredientFoods", "nutrition"]) {
      expect(entry).not.toHaveProperty(field);
    }
  });
});

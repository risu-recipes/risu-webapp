import { describe, expect, it } from "vitest";
import { makeOverview } from "../../test/recipeFixtures";
import { isStub, shownRating, splitLibrary } from "./library";

const stub = { id: "s1", title: "Salad", owner: { id: "u2", username: "anna", displayName: "Anna" }, available: false as const, savedAt: "2026-01-01T00:00:00Z", deletedAt: null };

describe("library", () => {
  it("tells stubs from recipes", () => {
    expect(isStub(stub)).toBe(true);
    expect(isStub(makeOverview())).toBe(false);
  });

  it("splits stubs from recipes and keeps each recipe once", () => {
    const soup = makeOverview({ id: "r1" });
    const result = splitLibrary([soup, stub, makeOverview({ id: "r1" }), makeOverview({ id: "r2" })]);
    expect(result.recipes.map((recipe) => recipe.id)).toEqual(["r1", "r2"]);
    expect(result.stubs).toEqual([stub]);
  });

  it("drops the stub of a saved recipe the viewer can still read", () => {
    const result = splitLibrary([stub, makeOverview({ id: "s1" }), makeOverview({ id: "r2" })]);
    expect(result.recipes.map((recipe) => recipe.id)).toEqual(["s1", "r2"]);
    expect(result.stubs).toEqual([]);
  });

  it("shows the own rating on own recipes and the community average on others'", () => {
    const own = makeOverview({ owner: { id: "u1", username: "jan", displayName: "Jan" }, rating: 5, community: { average: 3.5, count: 2, mine: null } });
    const other = makeOverview({ owner: { id: "u2", username: "leo", displayName: "Leo" }, rating: null, community: { average: 4.8, count: 3, mine: 4 } });
    expect(shownRating(own, "u1")).toBe(5);
    expect(shownRating(other, "u1")).toBe(4.8);
    expect(shownRating(other, undefined)).toBe(4.8);
  });
});

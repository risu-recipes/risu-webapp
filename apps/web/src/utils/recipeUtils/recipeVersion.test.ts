import { describe, expect, it } from "vitest";
import { recipeVersionOf } from "./recipeVersion";

describe("recipeVersionOf", () => {
  it("counts the changes of that recipe only", () => {
    const live = { changedRecipes: { r1: 2, r2: 5 }, recipeResyncs: 0 };
    expect(recipeVersionOf(live, "r1")).toBe(2);
    expect(recipeVersionOf(live, "r3")).toBe(0);
  });

  it("goes up for every recipe when the channel resyncs", () => {
    expect(recipeVersionOf({ changedRecipes: { r1: 2 }, recipeResyncs: 1 }, "r1")).toBe(3);
    expect(recipeVersionOf({ changedRecipes: {}, recipeResyncs: 1 }, "r9")).toBe(1);
  });
});

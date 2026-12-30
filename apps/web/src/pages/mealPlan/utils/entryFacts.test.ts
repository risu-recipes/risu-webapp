import type { EntryRecipe } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { entryFacts } from "./entryFacts";

const recipe = (patch: Partial<EntryRecipe>): EntryRecipe => ({ title: "Soup", totalTime: 1800, difficulty: 1, servings: 4, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [], ...patch });

describe("entryFacts", () => {
  it("joins time and difficulty", () => {
    expect(entryFacts({ recipe: recipe({}) })).toBe("30 min · Easy");
    expect(entryFacts({ recipe: recipe({ totalTime: 5400, difficulty: 4 }) })).toBe("1 h 30 · Hard");
  });

  it("leaves out what the recipe does not say", () => {
    expect(entryFacts({ recipe: recipe({ difficulty: 0 }) })).toBe("30 min");
    expect(entryFacts({ recipe: recipe({ totalTime: 0, difficulty: 0 }) })).toBeUndefined();
  });

  it("has nothing for a text", () => {
    expect(entryFacts({ recipe: null })).toBeUndefined();
  });
});

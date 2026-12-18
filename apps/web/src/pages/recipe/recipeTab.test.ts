import { describe, expect, it } from "vitest";
import { parseRecipeTab } from "./recipeTab";

describe("parseRecipeTab", () => {
  it("accepts steps", () => {
    expect(parseRecipeTab("steps")).toBe("steps");
  });

  it("defaults to ingredients for anything else", () => {
    expect(parseRecipeTab("ingredients")).toBe("ingredients");
    expect(parseRecipeTab(null)).toBe("ingredients");
    expect(parseRecipeTab("STEPS")).toBe("ingredients");
    expect(parseRecipeTab("")).toBe("ingredients");
  });
});

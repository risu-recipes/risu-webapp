import type { StepProgress } from "../hooks/useStepProgress";
import type { Recipe } from "../models/recipe";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecipePageContext, useRecipePage } from "./recipePageContext";

describe("useRecipePage", () => {
  it("returns the recipe and progress of the provider", () => {
    const value = {
      recipe: { id: "r1" } as Recipe,
      progress: { current: 0, done: [] } as unknown as StepProgress,
    };
    const { result } = renderHook(() => useRecipePage(), {
      wrapper: ({ children }) => (
        <RecipePageContext.Provider value={value}>
          {children}
        </RecipePageContext.Provider>
      ),
    });
    expect(result.current).toBe(value);
  });

  it("throws outside of the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useRecipePage())).toThrow(
      "useRecipePage must be used within"
    );
  });
});

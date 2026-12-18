import type { StepProgress } from "../hooks/useStepProgress";
import type { Recipe } from "../models/recipe";
import { createContext, useContext } from "react";

interface RecipePageContextObject {
  recipe: Recipe;
  /** Step progress and servings multiplier of the recipe. */
  progress: StepProgress;
  /** Ready picture URLs by step id, for a recipe that is not read by its id (a shared one). */
  stepPictureUrls?: Record<string, string>;
}

export const RecipePageContext = createContext<RecipePageContextObject | null>(
  null
);

/** The recipe on the recipe page together with its progress. */
export function useRecipePage() {
  const context = useContext(RecipePageContext);
  if (!context) {
    throw new Error("useRecipePage must be used within a RecipePageContext");
  }
  return context;
}

import type { StepProgress } from "../hooks/useStepProgress";
import type { Recipe } from "../models/recipe";
import { createContext, use } from "react";

interface RecipePageContextObject {
  recipe: Recipe;
  progress: StepProgress;
  /** By step id, for a recipe not read by its id (a shared one) */
  stepPictureUrls?: Record<string, string>;
}

export const RecipePageContext = createContext<RecipePageContextObject | null>(
  null
);

export function useRecipePage() {
  const context = use(RecipePageContext);
  if (!context) {
    throw new Error("useRecipePage must be used within a RecipePageContext");
  }
  return context;
}

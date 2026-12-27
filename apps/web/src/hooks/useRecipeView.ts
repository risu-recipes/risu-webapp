import { useState } from "react";
import { readText, writeText } from "../utils/deviceStorage";

export type RecipeView = "cards" | "list";

const storageKey = "risu.recipeView";

const readView = (): RecipeView => (readText(storageKey) === "cards" ? "cards" : "list");

/** One choice for My recipes and Discover, read before first render so going back keeps the page height */
export function useRecipeView(): [RecipeView, (view: RecipeView) => void] {
  const [view, setView] = useState(readView);
  const change = (next: RecipeView) => {
    setView(next);
    writeText(storageKey, next);
  };
  return [view, change];
}

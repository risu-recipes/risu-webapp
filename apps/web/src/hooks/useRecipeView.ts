import { useState } from "react";
import { readText, writeText } from "../utils/deviceStorage";

/** How a list of recipes is drawn */
export type RecipeView = "cards" | "list";

const storageKey = "risu.recipeView";

const readView = (): RecipeView => (readText(storageKey) === "cards" ? "cards" : "list");

/**
 * A list, or cards when they were chosen: one choice for My recipes and Discover, remembered on the device. It is read
 * before the first render, so going back to a page finds it as tall as it was.
 */
export function useRecipeView(): [RecipeView, (view: RecipeView) => void] {
  const [view, setView] = useState(readView);
  const change = (next: RecipeView) => {
    setView(next);
    writeText(storageKey, next);
  };
  return [view, change];
}

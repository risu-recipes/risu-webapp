import { useState } from "react";

/** How a list of recipes is drawn */
export type RecipeView = "cards" | "list";

const storageKey = "risu.recipeView";

function readView(): RecipeView {
  try {
    return localStorage.getItem(storageKey) === "cards" ? "cards" : "list";
  } catch {
    return "list";
  }
}

/**
 * A list, or cards when they were chosen: one choice for My recipes and Discover, remembered on the device. It is read
 * before the first render, so going back to a page finds it as tall as it was.
 */
export function useRecipeView(): [RecipeView, (view: RecipeView) => void] {
  const [view, setView] = useState(readView);
  const change = (next: RecipeView) => {
    setView(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Without storage the choice lasts as long as the page
    }
  };
  return [view, change];
}

export type RecipeTab = "ingredients" | "steps";

/** Anything but "steps" is ingredients */
export function parseRecipeTab(value: string | null): RecipeTab {
  return value === "steps" ? "steps" : "ingredients";
}

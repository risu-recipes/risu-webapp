export type RecipeTab = "ingredients" | "steps";

/** The `tab` search param of the recipe page; anything but "steps" is ingredients. */
export function parseRecipeTab(value: string | null): RecipeTab {
  return value === "steps" ? "steps" : "ingredients";
}

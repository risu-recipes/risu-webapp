import type { Ingredient } from "../../../../models/recipe";

const BASE_URL = "https://www.themealdb.com/images/ingredients/";

/**
 * TheMealDB's image of the ingredient, in its small size (200×200 px, a tenth
 * of the full 700×700 file). Its file names are the English name with
 * underscores for spaces; hyphens stay, accents may go, case does not matter.
 */
export const getIngredientImage = (ingredient: Ingredient) => {
  const imageName = ingredient.name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .replace(/\s+/g, "_")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return `${BASE_URL}${imageName}-small.png`;
};

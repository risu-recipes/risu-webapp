const BASE_URL = "https://www.themealdb.com/images/ingredients/";

/**
 * TheMealDB's image of an ingredient name, in its small size (200×200 px, a tenth of the full 700×700 file). Its
 * file names are the English name with underscores for spaces; hyphens stay, accents may go, case does not matter.
 */
export const getIngredientImage = (name: string) => {
  const imageName = name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .replace(/\s+/g, "_")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return `${BASE_URL}${imageName}-small.png`;
};

/**
 * The picture of an ingredient: its linked food's (so German names get one too), else the one its own name finds.
 * A linked food without a picture of its own also falls back to the name.
 */
export const ingredientImageOf = (name: string, food: { image: string | null } | undefined) => getIngredientImage(food?.image ?? name);

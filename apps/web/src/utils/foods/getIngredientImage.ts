const BASE_URL = "https://www.themealdb.com/images/ingredients/";

/**
 * TheMealDB's image of an ingredient name, in its small size (200×200 px, a tenth of the full 700×700 file). Its
 * file names are the English name with underscores for spaces; hyphens stay, accents may go, case does not matter.
 * Only for the picture name of a food of the food list: what somebody typed must not reach another site.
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

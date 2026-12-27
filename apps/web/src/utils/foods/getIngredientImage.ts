const BASE_URL = "https://www.themealdb.com/images/ingredients/";

/**
 * The small image (200×200 px); file names are the English name with underscores for spaces. Pass only names
 * from the food list: typed text must not reach another site.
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

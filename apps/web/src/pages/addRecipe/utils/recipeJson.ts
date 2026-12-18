import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import { resolveCategoryIds } from "../../../utils/recipeUtils/exportImportUtils";
import { normalizeIngredientRefs } from "../../../utils/recipeUtils/normalizeIngredientRefs";
import { normalizeSources } from "../../../utils/recipeUtils/normalizeSources";
import { parseRecipeJson } from "../../../utils/recipeUtils/recipeSchema";

/**
 * The fields the JSON view shows and takes back, in the order of the AI
 * example. Identity, rights (visibility) and the photo stay with the
 * form: they are left out of the text and kept when it is applied.
 */
const JSON_FIELDS = [
  "title",
  "description",
  "categoryIds",
  "difficulty",
  "rating",
  "prepTime",
  "cookingTime",
  "ingredientCategories",
  "amountsTo",
  "stepCategories",
  "note",
  "sources",
] as const satisfies readonly (keyof RecipeDraft)[];

/** The recipe being edited as the JSON the editor's JSON view shows. */
export function recipeToJson(recipe: RecipeDraft): string {
  const fields = Object.fromEntries(
    JSON_FIELDS.map((key) => [key, recipe[key]])
  );
  return JSON.stringify(fields, null, 2);
}

export type ApplyJsonResult =
  | { success: true; recipe: RecipeDraft } |
  { success: false; error: string };

/**
 * Puts edited JSON back into the recipe being edited. The JSON stands for the
 * whole content: a field left out becomes empty, as in an import. Categories
 * may be given by id or label, as in an import. The language is not part of the
 * shown text, so it changes only when the JSON names one.
 */
export function applyRecipeJson(
  current: RecipeDraft,
  text: string,
  allCategories: RecipeCategory[]
): ApplyJsonResult {
  const result = parseRecipeJson(text);
  if (!result.success) return result;

  const parsed = result.recipe;
  const content = Object.fromEntries(
    JSON_FIELDS.map((key) => [key, parsed[key]])
  ) as Pick<RecipeDraft, (typeof JSON_FIELDS)[number]>;
  return {
    success: true,
    recipe: normalizeIngredientRefs({
      ...current,
      ...content,
      language: parsed.language ?? current.language,
      categoryIds: resolveCategoryIds({ categoryIds: parsed.categoryIds, categories: parsed.categories }, allCategories),
      sources: normalizeSources(content.sources),
    }),
  };
}

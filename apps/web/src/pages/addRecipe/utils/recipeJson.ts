import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { resolveCategoryIds } from "@/utils/recipeUtils/exportImportUtils";
import { normalizeIngredientRefs } from "@/utils/recipeUtils/normalizeIngredientRefs";
import { normalizeSources } from "@/utils/recipeUtils/normalizeSources";
import { parseRecipeJson } from "./recipeSchema";

/** Identity, rights (visibility) and the photo stay with the form, and the language changes only when the JSON names one */
type JsonField = Exclude<keyof RecipeDraft, "visibility" | "language">;

/**
 * The fields the JSON view shows and takes back, in the order of the AI example. A new field of a recipe does not
 * compile until it is named here (or left out above): it would be missing in the text and emptied when that is applied.
 */
const JSON_FIELDS = Object.keys({
  title: true,
  description: true,
  categoryIds: true,
  difficulty: true,
  rating: true,
  prepTime: true,
  cookingTime: true,
  ingredientCategories: true,
  amountsTo: true,
  stepCategories: true,
  note: true,
  sources: true,
} satisfies Record<JsonField, true>) as JsonField[];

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
  ) as Pick<RecipeDraft, JsonField>;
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

/** The JSON inside an answer of an AI chat, which often wraps it in a code block and a sentence. */
export function withoutCodeFence(text: string): string {
  // Plain JSON may have backticks in one of its own texts
  if (text.trimStart().startsWith("{")) return text.trim();
  const [, block] = text.split("```");
  return (block?.replace(/^json/i, "") ?? text).trim();
}

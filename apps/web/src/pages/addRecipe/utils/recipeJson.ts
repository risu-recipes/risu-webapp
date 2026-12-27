import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { resolveCategoryIds } from "@/utils/recipeUtils/exportImportUtils";
import { normalizeIngredientRefs } from "@/utils/recipeUtils/normalizeIngredientRefs";
import { normalizeSources } from "@/utils/recipeUtils/normalizeSources";
import { parseRecipeJson } from "./recipeSchema";

/** Visibility and photo stay with the form; language changes only if the JSON names one */
type JsonField = Exclude<keyof RecipeDraft, "visibility" | "language">;

/**
 * JSON view fields, in AI example order. New recipe fields must be listed here or excluded above, else applying
 * the text empties them.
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

export function recipeToJson(recipe: RecipeDraft): string {
  const fields = Object.fromEntries(
    JSON_FIELDS.map((key) => [key, recipe[key]])
  );
  return JSON.stringify(fields, null, 2);
}

export type ApplyJsonResult =
  | { success: true; recipe: RecipeDraft } |
  { success: false; error: string };

/** The JSON is the whole content: omitted fields empty, categories by id or label, language only if named */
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

/** AI chats often wrap JSON in a code block and a sentence */
export function withoutCodeFence(text: string): string {
  // Plain JSON may have backticks in one of its own texts
  if (text.trimStart().startsWith("{")) return text.trim();
  const [, block] = text.split("```");
  return (block?.replace(/^json/i, "") ?? text).trim();
}

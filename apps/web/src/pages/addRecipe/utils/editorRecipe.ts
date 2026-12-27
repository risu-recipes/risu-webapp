import type { Ingredient, Recipe, RecipeDraft, Step, StepCategory } from "@/models/recipe";
import { recipeFieldsSchema } from "@risu/shared/recipe";
import { normalizeIngredientRefs } from "@/utils/recipeUtils/normalizeIngredientRefs";
import { normalizeSources } from "@/utils/recipeUtils/normalizeSources";

const DRAFT_KEYS = Object.keys(recipeFieldsSchema.shape) as (keyof RecipeDraft)[];

/** The amount a new ingredient row starts with */
export const NEW_INGREDIENT_AMOUNT = 1;

export function buildEditRecipe(loaded: Recipe): RecipeDraft {
  const fields = Object.fromEntries(DRAFT_KEYS.map((key) => [key, loaded[key]])) as unknown as RecipeDraft;
  return withoutBlankIngredients(normalizeIngredientRefs(fields));
}

/** Only the line being typed in may be blank. Returns the same object when there is no blank one. */
export function withoutBlankIngredients(recipe: RecipeDraft): RecipeDraft {
  const { ingredientCategories: groups } = recipe;
  if (!groups.some((group) => group.ingredients.some(isBlankIngredient))) return recipe;
  return { ...recipe, ingredientCategories: groups.map((group) => ({ ...group, ingredients: group.ingredients.filter((i) => !isBlankIngredient(i)) })) };
}

/** JSON with the fields in a fixed order, as a sheet may put back the same ones in another */
const comparable = (value: unknown): string =>
  JSON.stringify(value, (_key, part: unknown) =>
    part !== null && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part);

/** Whether an ingredient is the same as before, however its fields are ordered */
export const isSameIngredient = (one: Ingredient, other: Ingredient): boolean => comparable(trimDescription(one)) === comparable(trimDescription(other));

/** Blank ingredients and unnamed empty groups are nothing to lose */
export function comparableRecipe(recipe: RecipeDraft): string {
  const { ingredientCategories } = withoutBlankIngredients(recipe);
  return comparable({ ...recipe, ingredientCategories: ingredientCategories.filter(keepsGroup), stepCategories: recipe.stepCategories.filter(keepsGroup) });
}

/**
 * Drops blank rows, cleans sources and descriptions, dedupes step ids. A nameless ingredient with amount, unit
 * or description stays, for `validateRecipe` to report.
 */
export function buildSavePayload(recipe: RecipeDraft, hasPicture: (stepId: string) => boolean = () => false): RecipeDraft {
  return normalizeIngredientRefs({
    ...recipe,
    ingredientCategories: recipe.ingredientCategories
      .map((category) => ({
        ...category,
        ingredients: category.ingredients.filter((i) => !isBlankIngredient(i)).map(trimDescription),
      }))
      .filter(keepsGroup),
    stepCategories: recipe.stepCategories
      .map((category) => ({ ...category, steps: category.steps.filter((s) => !isBlankStep(s, hasPicture)) }))
      .filter(keepsGroup),
    sources: normalizeSources(recipe.sources),
  });
}

/** The amount may still be a new row's default */
export function isBlankIngredient(ingredient: Ingredient): boolean {
  return (
    !ingredient.name.trim() &&
    !ingredient.unit.trim() &&
    !ingredient.info?.trim() &&
    (ingredient.amount === 0 || ingredient.amount === NEW_INGREDIENT_AMOUNT)
  );
}

/** A step with only a timer or links is not blank: `validateRecipe` asks for its text */
function isBlankStep(step: Step, hasPicture: (stepId: string) => boolean): boolean {
  return !step.text.trim() && step.ingredientRefs.length === 0 && step.timer === undefined && !hasPicture(step.id);
}

export function hasNoSteps({ steps }: StepCategory, hasPicture: (stepId: string) => boolean): boolean {
  return steps.every((step) => isBlankStep(step, hasPicture));
}

function keepsGroup(group: { name: string; ingredients?: unknown[]; steps?: unknown[] }): boolean {
  return Boolean(group.name.trim()) || (group.ingredients ?? group.steps ?? []).length > 0;
}

export function trimDescription(ingredient: Ingredient): Ingredient {
  const { info, ...rest } = ingredient;
  const trimmed = info?.trim();
  return trimmed ? { ...rest, info: trimmed } : rest;
}

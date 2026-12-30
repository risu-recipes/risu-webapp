import type { RecipeInput } from "@risu/shared/recipe";
import type { Category } from "../../imports/parsing/toRecipeJson";
import type { PartsBefore } from "./recipeGroups";
import { difficultyLevels, difficultyRanges } from "@risu/shared/recipe";
import { z } from "zod";
import { aiRecipeSchema, fromAiRecipe } from "./aiRecipe";
import { orStored } from "./values";

const stepGroupSchema = aiRecipeSchema.shape.stepGroups.element;
const stepSchema = stepGroupSchema.shape.steps.element;

/** With ids for steps too, to know which one a change belongs to */
export const changedRecipeSchema = aiRecipeSchema.extend({
  stepGroups: z.array(stepGroupSchema.extend({ steps: z.array(stepSchema.extend({ id: z.string() })) })),
});
export type AiChangedRecipe = z.output<typeof changedRecipeSchema>;

interface ShownRecipe {
  /** The recipe as the AI sees and answers it */
  recipe: AiChangedRecipe;
  before: PartsBefore;
}

/** Ids are short, as the AI has to repeat them all */
export function showRecipe(recipe: RecipeInput, categories: Category[]): ShownRecipe {
  const before: PartsBefore = { ingredients: new Map(), steps: new Map() };
  const shownIds = new Map<string, string>();
  const ingredientGroups = recipe.ingredientCategories.map((group) => ({
    name: group.name,
    ingredients: group.ingredients.map((ingredient) => {
      const id = `i${before.ingredients.size + 1}`;
      before.ingredients.set(id, ingredient);
      shownIds.set(ingredient.id, id);
      const { name, amount, unit, scales = true, info = "" } = ingredient;
      return { id, name, amount, unit, scales, note: info };
    }),
  }));
  const stepGroups = recipe.stepCategories.map((group) => ({
    name: group.name,
    steps: group.steps.map((step) => {
      const id = `s${before.steps.size + 1}`;
      before.steps.set(id, step);
      return { id, text: step.text, ingredientIds: step.ingredientRefs.flatMap((ref) => shownIds.get(ref) ?? []) };
    }),
  }));
  return {
    before,
    recipe: {
      title: recipe.title,
      description: recipe.description,
      language: recipe.language,
      servings: recipe.amountsTo,
      prepMinutes: Math.round(recipe.prepTime / 60),
      cookMinutes: Math.round(recipe.cookingTime / 60),
      difficulty: difficultyLevels.find((level) => recipe.difficulty <= difficultyRanges[level].to) ?? "hard",
      categories: categories.filter(({ id }) => recipe.categoryIds.includes(id)).map(({ name }) => name),
      ingredientGroups,
      stepGroups,
      note: recipe.note,
      source: recipe.sources[0]?.name ?? "",
    },
  };
}

/** What the AI left as it was shown stays exactly as it is stored. Null when it could not be saved */
export function changedRecipe(recipe: RecipeInput, shown: ShownRecipe, answer: AiChangedRecipe, categories: Category[]): RecipeInput | null {
  const changed = fromAiRecipe(answer, categories, { before: shown.before });
  return changed && {
    ...recipe,
    ...changed,
    description: orStored(changed.description, recipe.description),
    note: orStored(changed.note, recipe.note),
    language: changed.language ?? recipe.language,
    rating: recipe.rating,
    sources: recipe.sources,
    ...(answer.difficulty === shown.recipe.difficulty ? { difficulty: recipe.difficulty } : {}),
    ...(answer.prepMinutes === shown.recipe.prepMinutes ? { prepTime: recipe.prepTime } : {}),
    ...(answer.cookMinutes === shown.recipe.cookMinutes ? { cookingTime: recipe.cookingTime } : {}),
  };
}

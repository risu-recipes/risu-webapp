import type { DifficultyLevel } from "@risu/shared/recipe";
import type { Category, ImportedRecipeJson } from "../../imports/parsing/toRecipeJson";
import { difficultyLevels, languageSchema, recipeInputSchema, recipeLimits } from "@risu/shared/recipe";
import { z } from "zod";

/** What the AI writes a recipe in. Minutes instead of seconds, as models get those right; every field is always there */
export const aiRecipeSchema = z.object({
  title: z.string(),
  description: z.string(),
  language: z.string(),
  servings: z.object({ amount: z.number(), unit: z.string() }),
  prepMinutes: z.number(),
  cookMinutes: z.number(),
  difficulty: z.enum(difficultyLevels),
  categories: z.array(z.string()),
  ingredientGroups: z.array(
    z.object({
      name: z.string(),
      ingredients: z.array(z.object({ id: z.string(), name: z.string(), amount: z.number(), unit: z.string(), scales: z.boolean(), note: z.string() })),
    })
  ),
  stepGroups: z.array(z.object({ name: z.string(), steps: z.array(z.object({ text: z.string(), ingredientIds: z.array(z.string()) })) })),
  note: z.string(),
  source: z.string(),
});
export type AiRecipe = z.output<typeof aiRecipeSchema>;

const difficultyOf: Record<DifficultyLevel, number> = { easy: 1, medium: 3, hard: 5 };

const clip = (text: string, max: number) => text.trim().slice(0, max);
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);
const seconds = (minutes: number) => Math.round(Math.min(positive(minutes), 365 * 24 * 60) * 60);

/** Null when it is no recipe that could be saved. `url` is the page it was read from */
export function fromAiRecipe(recipe: AiRecipe, categories: Category[], page?: { url: string; siteName: string }): ImportedRecipeJson | null {
  const ids = new Map<string, string>();
  const ingredientCategories = recipe.ingredientGroups.slice(0, recipeLimits.groups).map((group) => ({
    name: clip(group.name, recipeLimits.groupName),
    ingredients: group.ingredients
      .filter(({ name }) => name.trim() !== "")
      .slice(0, recipeLimits.ingredientsPerGroup)
      .map((ingredient) => {
        // Numbered anew, as the AI may use an id twice
        const id = `ing-${ids.size + 1}`;
        ids.set(ids.has(ingredient.id) ? `${ingredient.id}#${id}` : ingredient.id, id);
        const info = clip(ingredient.note, recipeLimits.ingredientInfo);
        return {
          id,
          name: clip(ingredient.name, recipeLimits.ingredientName),
          amount: positive(ingredient.amount),
          unit: clip(ingredient.unit, recipeLimits.unit),
          ...(ingredient.scales ? {} : { scales: false }),
          ...(info ? { info } : {}),
        };
      }),
  }));
  let stepNumber = 0;
  const stepCategories = recipe.stepGroups.slice(0, recipeLimits.groups).map((group) => ({
    name: clip(group.name, recipeLimits.groupName),
    steps: group.steps
      .filter(({ text }) => text.trim() !== "")
      .slice(0, recipeLimits.stepsPerGroup)
      .map((step) => ({
        id: `step-${++stepNumber}`,
        text: clip(step.text, recipeLimits.stepText),
        ingredientRefs: [...new Set(step.ingredientIds.flatMap((id) => ids.get(id) ?? []))].slice(0, recipeLimits.ingredientsPerStep),
      })),
  }));
  const names = new Set(recipe.categories.map((name) => name.trim().toLowerCase()));
  const language = languageSchema.safeParse(recipe.language).data;
  const sourceName = clip(page?.siteName || recipe.source, recipeLimits.sourceName);
  const imported: ImportedRecipeJson = {
    title: clip(recipe.title, recipeLimits.title),
    description: clip(recipe.description, recipeLimits.description),
    ...(language ? { language } : {}),
    categoryIds: categories.filter(({ name }) => names.has(name.trim().toLowerCase())).map(({ id }) => id).slice(0, recipeLimits.categories),
    difficulty: difficultyOf[recipe.difficulty],
    rating: 0,
    prepTime: seconds(recipe.prepMinutes),
    cookingTime: seconds(recipe.cookMinutes),
    ingredientCategories: ingredientCategories.filter(({ ingredients }) => ingredients.length > 0),
    amountsTo: { amount: positive(recipe.servings.amount), unit: clip(recipe.servings.unit, recipeLimits.unit) },
    stepCategories: stepCategories.filter(({ steps }) => steps.length > 0),
    note: clip(recipe.note, recipeLimits.note),
    sources: sourceName || page ? [{ name: sourceName, url: clip(page?.url ?? "", recipeLimits.sourceUrl) }] : [],
  };
  const isEmpty = imported.ingredientCategories.length === 0 && imported.stepCategories.length === 0;
  return !isEmpty && recipeInputSchema.safeParse({ language: "en", ...imported, rating: null }).success ? imported : null;
}

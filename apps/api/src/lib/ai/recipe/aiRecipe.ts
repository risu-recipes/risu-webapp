import type { DifficultyLevel } from "@risu/shared/recipe";
import type { Category, ImportedRecipeJson } from "../../imports/parsing/toRecipeJson";
import type { PartsBefore, ReadableGroups } from "./recipeGroups";
import { difficultyLevels, languageSchema, recipeInputSchema, recipeLimits } from "@risu/shared/recipe";
import { z } from "zod";
import { groupsOf } from "./recipeGroups";
import { clip, positive } from "./values";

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

interface ReadOptions {
  /** The page it was read from */
  page?: { url: string; siteName: string };
  before?: PartsBefore;
}

export const difficultyOf: Record<DifficultyLevel, number> = { easy: 1, medium: 3, hard: 5 };

const seconds = (minutes: number) => Math.round(Math.min(positive(minutes), 365 * 24 * 60) * 60);

/** Null when it is no recipe that could be saved */
export function fromAiRecipe(recipe: Omit<AiRecipe, "stepGroups"> & Pick<ReadableGroups, "stepGroups">, categories: Category[], { page, before }: ReadOptions = {}): ImportedRecipeJson | null {
  const { ingredientCategories, stepCategories } = groupsOf(recipe, before);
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
    ingredientCategories,
    amountsTo: { amount: positive(recipe.servings.amount), unit: clip(recipe.servings.unit, recipeLimits.unit) },
    stepCategories,
    note: clip(recipe.note, recipeLimits.note),
    sources: sourceName || page ? [{ name: sourceName, url: clip(page?.url ?? "", recipeLimits.sourceUrl) }] : [],
  };
  const isEmpty = imported.ingredientCategories.length === 0 && imported.stepCategories.length === 0;
  return !isEmpty && recipeInputSchema.safeParse({ language: "en", ...imported, rating: null }).success ? imported : null;
}

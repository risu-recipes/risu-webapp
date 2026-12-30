import type { FoundRecipe, FoundRecipes } from "../foundRecipe";
import type { SourceFetch } from "../sourceFetch";
import { z } from "zod";
import { foundRecipe, unknownDate } from "../foundRecipe";
import { createRecipeCollector } from "../recipeCollector";
import { SourceError } from "../sourceError";
import { webAddress } from "../webAddress";
import { measureOf, stepGroupsOf } from "./mealText";

const origin = "https://www.themealdb.com";
export const theMealDbName = "TheMealDB";

/** The API has no list of all recipes, only one per first letter */
const letters = [..."abcdefghijklmnopqrstuvwxyz0123456789"];

/** It has no lunch or dinner, so the meals of these categories count as both */
const mainDishes = new Set(["Beef", "Chicken", "Goat", "Lamb", "Pasta", "Pork", "Seafood", "Vegan", "Vegetarian"]);
/** Says nothing about a recipe */
const noCategory = "Miscellaneous";

const text = z.string().nullish().transform((value) => value?.trim() ?? "");
const mealSchema = z.object({
  idMeal: z.string().regex(/^\d{1,20}$/),
  strMeal: text,
  strCategory: text,
  strArea: text,
  strCountry: text,
  strInstructions: text,
  strMealThumb: text,
  strSource: text,
  strYoutube: text,
  dateModified: text,
}).loose();
type Meal = z.output<typeof mealSchema>;
/** `meals` is null or a text for a letter without recipes */
const answerSchema = z.object({ meals: z.unknown() });

function ingredientsOf(meal: Meal) {
  return Array.from({ length: 20 }, (_, index) => index + 1).flatMap((number) => {
    const name = text.safeParse(meal[`strIngredient${number}`]).data;
    return name ? [{ id: `i${number}`, name, ...measureOf(text.safeParse(meal[`strMeasure${number}`]).data ?? "") }] : [];
  });
}

function categoriesOf(meal: Meal): string[] {
  const names = [...(mainDishes.has(meal.strCategory) ? ["Lunch", "Dinner"] : []), meal.strCategory, meal.strArea || meal.strCountry];
  return names.filter((name) => name && name !== noCategory);
}

function sourcesOf(meal: Meal, page: string) {
  const source = webAddress(meal.strSource);
  const video = webAddress(meal.strYoutube);
  return [
    { name: theMealDbName, url: page },
    ...(source ? [{ name: new URL(source).hostname.replace(/^www\./, ""), url: source }] : []),
    ...(video ? [{ name: "YouTube", url: video }] : []),
  ];
}

function createdAtOf(meal: Meal): string {
  const date = new Date(`${meal.dateModified.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? unknownDate : date.toISOString();
}

export function toFoundRecipe(raw: unknown): FoundRecipe | undefined {
  const meal = mealSchema.safeParse(raw).data;
  if (!meal) return undefined;
  const page = `${origin}/meal/${meal.idMeal}`;
  const picture = webAddress(meal.strMealThumb);
  return foundRecipe({
    fields: {
      id: meal.idMeal,
      title: meal.strMeal,
      language: "en",
      ownerName: theMealDbName,
      categories: categoriesOf(meal),
      ingredientCategories: [{ name: "", ingredients: ingredientsOf(meal) }],
      stepCategories: stepGroupsOf(meal.strInstructions),
      sources: sourcesOf(meal, page),
      createdAt: createdAtOf(meal),
    },
    pictures: { cover: picture, coverThumb: picture && `${picture}/medium`, steps: {} },
    originalUrl: page,
  });
}

/** The key is part of the address, so a wrong one is an address that does not exist */
async function mealsWith(fetch: Pick<SourceFetch, "json">, apiKey: string, letter: string): Promise<unknown[]> {
  const answer = await fetch.json(`${origin}/api/json/v1/${encodeURIComponent(apiKey)}/search.php?f=${letter}`);
  if (answer === undefined) throw new SourceError("source_key_refused");
  const { data } = answerSchema.safeParse(answer);
  if (!data) throw new SourceError("source_unreadable");
  return Array.isArray(data.meals) ? data.meals : [];
}

/** One request after the other, to be a light guest */
export async function readTheMealDb(fetch: Pick<SourceFetch, "json">, apiKey: string): Promise<FoundRecipes> {
  const found = createRecipeCollector();
  for (const letter of letters) {
    for (const raw of await mealsWith(fetch, apiKey, letter)) found.add(toFoundRecipe(raw));
  }
  return { name: theMealDbName, recipes: found.recipes() };
}

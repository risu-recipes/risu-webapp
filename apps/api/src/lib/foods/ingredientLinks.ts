import type { Food } from "@risu/shared/foods/foodData";
import type { ByFoodLanguage } from "@risu/shared/foods/foodLanguage";
import type { Page } from "@risu/shared/page";
import type { Ingredient, LinkedFood } from "@risu/shared/recipe";
import type { DbCtx, ServiceCtx } from "../../context";
import type { Catalog } from "./catalog";
import { foodChoiceFor, unlinkedIngredientsOf, withFood } from "@risu/shared/foods/linkRules";
import { mapNames, searchFoods, searchNameAndWords } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { and, asc, eq } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { applyRecipePatch } from "../mcp/recipePatch";
import { getRecipe, updateRecipe } from "../recipes/recipes";
import { getCatalog } from "./catalog";
import { foodUsage } from "./recipeFoods";

/** A food as the food tools show it: its name in each language it has one in, its aisle and its broader food */
export interface FoodSummary {
  id: string;
  names: ByFoodLanguage<string>;
  aisle: Food["aisle"];
  parent: string | null;
  /** The spelling the search found it by, when that is not its name */
  alsoKnownAs?: string;
}

const summaryOf = (food: Food, alsoKnownAs?: string): FoodSummary => ({
  id: food.id,
  names: mapNames(food.names, ({ name }) => name),
  aisle: food.aisle,
  parent: food.parent,
  ...(alsoKnownAs ? { alsoKnownAs } : {}),
});

export const maxFoodSearchResults = 20;

/** Foods for a search text, best first, as the editor's food sheet finds them */
export function searchFoodSummaries(ctx: DbCtx, text: string, language: string | undefined): FoodSummary[] {
  const catalog = getCatalog(ctx);
  const { uses } = foodUsage(ctx);
  return searchFoods(catalog.foods, text, { language, limit: maxFoodSearchResults, usesOf: (food) => uses.get(food.id) ?? 0 }).map(({ food, alsoKnownAs }) => summaryOf(food, alsoKnownAs));
}

/** Foods an unlinked name may mean: the search for the whole name, then for its words from the last one */
export function candidateFoods(catalog: Catalog, name: string, language: string | undefined, limit = 3): FoodSummary[] {
  return searchNameAndWords(catalog.foods, name, { language, limit }).map(({ food, alsoKnownAs }) => summaryOf(food, alsoKnownAs));
}

/** An ingredient of one of the caller's recipes that links to no food and was not set to "No food" */
export interface UnlinkedIngredient {
  recipeId: string;
  recipeTitle: string;
  ingredientId: string;
  name: string;
  amount: number;
  unit: string;
  candidates: FoodSummary[];
}

/** Unlinked ingredients of the viewer's own recipes, oldest recipe first, one page at a time */
export function listUnlinkedIngredients(ctx: ServiceCtx, viewer: { id: string }, query: { recipeId?: string; page: number; pageSize: number }): Page<UnlinkedIngredient> {
  const catalog = getCatalog(ctx);
  const own = eq(recipes.ownerId, viewer.id);
  const rows = ctx.db
    .select({ id: recipes.id, title: recipes.title, language: recipes.language, ingredientCategories: recipes.ingredientCategories })
    .from(recipes)
    .where(query.recipeId ? and(own, eq(recipes.id, query.recipeId)) : own)
    .orderBy(asc(recipes.createdAt), asc(recipes.id))
    .all();
  if (query.recipeId && rows.length === 0) {
    // Someone else's recipe reads as missing too, as with the other recipe tools
    getRecipe(ctx, viewer, query.recipeId);
    throw new CodedHttpException(403, "forbidden", "Only the owner's own recipes are listed");
  }
  const unlinked = rows.flatMap((recipe) => unlinkedIngredientsOf(catalog, recipe).map((ingredient) => ({ recipe, ingredient })));
  const start = (query.page - 1) * query.pageSize;
  // The same name comes up in many recipes, and each search goes through every food
  const candidates = new Map<string, FoodSummary[]>();
  const candidatesFor = (name: string, language: string) => {
    const key = `${language}\n${name}`;
    if (!candidates.has(key)) candidates.set(key, candidateFoods(catalog, name, language));
    return candidates.get(key)!;
  };
  const items = unlinked.slice(start, start + query.pageSize).map(({ recipe, ingredient }) => ({
    recipeId: recipe.id,
    recipeTitle: recipe.title,
    ingredientId: ingredient.id,
    name: ingredient.name,
    amount: ingredient.amount,
    unit: ingredient.unit,
    candidates: candidatesFor(ingredient.name, recipe.language),
  }));
  return { items, total: unlinked.length, page: query.page, pageSize: query.pageSize };
}

/** Which food each listed ingredient should have: a food id, "none", or "auto" for matching by the name again */
export interface IngredientLinksInput {
  recipeId: string;
  links: { ingredientId: string; food: string }[];
  /** The `updatedAt` the caller read; the change is refused when the recipe changed since */
  baseUpdatedAt?: string;
}

/**
 * Links ingredients of a recipe the viewer may change, leaving every other ingredient as it is. A food the line
 * already matches on its own is stored as automatic, as the editor does, so the recipe follows later list changes.
 * Returns each listed ingredient's food afterwards (null without one).
 */
export async function linkIngredientFoods(ctx: ServiceCtx, viewer: { id: string }, input: IngredientLinksInput): Promise<{ updatedAt: string; links: Record<string, LinkedFood | null> }> {
  const recipe = getRecipe(ctx, viewer, input.recipeId);
  const catalog = getCatalog(ctx);
  const wanted = new Map(input.links.map((link) => [link.ingredientId, link.food]));
  const ids = new Set(recipe.ingredientCategories.flatMap((group) => group.ingredients.map((ingredient) => ingredient.id)));
  const missing = [...wanted.keys()].filter((id) => !ids.has(id));
  if (missing.length > 0) throw new CodedHttpException(400, "validation_failed", `The recipe has no ingredient ${missing.join(", ")}`);
  const relinked = (ingredient: Ingredient): Ingredient => {
    const food = wanted.get(ingredient.id);
    if (food === undefined) return ingredient;
    if (food === "auto" || food === noFood) return withFood(ingredient, food === noFood ? noFood : undefined);
    const id = catalog.resolveId(food);
    if (!catalog.byId.has(id)) throw new CodedHttpException(400, "validation_failed", `There is no food ${food}; find ids with search_foods`);
    return withFood(ingredient, foodChoiceFor(catalog, ingredient, recipe.language, id));
  };
  const ingredientCategories = recipe.ingredientCategories.map((group) => ({ ...group, ingredients: group.ingredients.map(relinked) }));
  const updated = await updateRecipe(ctx, viewer, input.recipeId, applyRecipePatch(recipe, { ingredientCategories }), input.baseUpdatedAt);
  return { updatedAt: updated.updatedAt, links: Object.fromEntries([...wanted.keys()].map((id) => [id, updated.ingredientFoods[id] ?? null])) };
}

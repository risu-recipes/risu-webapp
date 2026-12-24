import type { Food } from "@risu/shared/foods/foodData";
import type { Ingredient, LinkedFood, RecipeInput } from "@risu/shared/recipe";
import type { DbCtx } from "../../context";
import type { Tx } from "../instance/seedOnce";
import type { Catalog } from "./catalog";
import { createHash } from "node:crypto";
import { gramsOf } from "@risu/shared/foods/grams";
import { foodOfIngredient, withFood } from "@risu/shared/foods/linkRules";
import { isCountedLine } from "@risu/shared/foods/pantry";
import { foodNameIn, foodPictureName } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { roundTo } from "@risu/shared/units";
import { and, countDistinct, eq, inArray, sql } from "drizzle-orm";
import { instanceSettings, recipeFoods, recipes } from "../../db/schema";
import { getCatalog } from "./catalog";
import { recipeBatchSize, recipesInBatches } from "./recipeBatches";
import { privateNameMinPeople } from "./unmatched";

type RecipeIngredients = Pick<RecipeInput, "language" | "ingredientCategories">;

interface Link {
  ingredient: Ingredient;
  food: Food;
  chosen: boolean;
}

/** The food of each linked ingredient (see `foodOfIngredient`) */
export function linksOf(catalog: Catalog, recipe: RecipeIngredients): Link[] {
  return recipe.ingredientCategories.flatMap((group) =>
    group.ingredients.flatMap((ingredient) => {
      const linked = foodOfIngredient(catalog, ingredient, recipe.language);
      return linked ? [{ ingredient, ...linked }] : [];
    })
  );
}

/** `ingredientFoods` of a recipe the API returns */
export function ingredientFoodsOf(catalog: Catalog, recipe: RecipeIngredients, links = linksOf(catalog, recipe)): Record<string, LinkedFood> {
  return Object.fromEntries(links.map(({ ingredient, food, chosen }) => [ingredient.id, { id: food.id, name: foodNameIn(food, recipe.language), image: foodPictureName(food), aisle: food.aisle, chosen }]));
}

/**
 * The recipe as it is stored: a chosen food the server does not know (from an import, another server, or deleted
 * since) is dropped, so the ingredient is matched by its name again; an old id of a merged food becomes the new one.
 */
export function withKnownFoods<T extends RecipeIngredients>(catalog: Catalog, recipe: T): T {
  const known = (ingredient: Ingredient): Ingredient => {
    if (ingredient.food === undefined || ingredient.food === noFood) return ingredient;
    const id = catalog.resolveId(ingredient.food);
    if (id === ingredient.food && catalog.byId.has(id)) return ingredient;
    return withFood(ingredient, catalog.byId.has(id) ? id : undefined);
  };
  return { ...recipe, ingredientCategories: recipe.ingredientCategories.map((group) => ({ ...group, ingredients: group.ingredients.map(known) })) };
}

/**
 * The recipe's rows of `recipe_foods`: one per food, its grams added up (null when one of its amounts does not tell),
 * and `small` when none of its lines counts for matching (see `isCountedLine`)
 */
export function recipeFoodRows(catalog: Catalog, recipeId: string, recipe: RecipeIngredients) {
  const grams = new Map<string, number | null>();
  const counted = new Set<string>();
  for (const { ingredient, food } of linksOf(catalog, recipe)) {
    const these = gramsOf(ingredient.amount, ingredient.unit, food);
    const sum = grams.has(food.id) ? grams.get(food.id)! : 0;
    grams.set(food.id, sum === null || these === null ? null : roundTo(sum + these, 1));
    if (isCountedLine(ingredient)) counted.add(food.id);
  }
  return [...grams].map(([foodId, value]) => ({ recipeId, foodId, grams: value, small: !counted.has(foodId) }));
}

/** Rebuilds the recipe's `recipe_foods` rows; call inside the transaction that saves the recipe */
export function writeRecipeFoods(tx: Tx, catalog: Catalog, recipeId: string, recipe: RecipeIngredients): void {
  tx.delete(recipeFoods).where(eq(recipeFoods.recipeId, recipeId)).run();
  const rows = recipeFoodRows(catalog, recipeId, recipe);
  if (rows.length > 0) tx.insert(recipeFoods).values(rows).run();
}

/**
 * What saving a recipe needs of the foods: the recipe as it is stored (see `withKnownFoods`), the catalog it was
 * checked against (for the answer), and `write`, which rebuilds its `recipe_foods` rows inside the save's transaction
 */
export function recipeFoodsForSave<T extends RecipeIngredients>(ctx: DbCtx, recipe: T): { catalog: Catalog; recipe: T; write: (tx: Tx, recipeId: string) => void } {
  const catalog = getCatalog(ctx);
  const known = withKnownFoods(catalog, recipe);
  return { catalog, recipe: known, write: (tx, recipeId) => writeRecipeFoods(tx, catalog, recipeId, known) };
}

interface FoodUsage {
  /** How many recipes use each food */
  uses: Map<string, number>;
  /** Changes with the food list and with the counts */
  version: string;
}

/** Worked out once per database and catalog, until a recipe changes */
const usageCache = new WeakMap<DbCtx["db"], FoodUsage & { catalogVersion: string }>();

/** Call after a recipe changed (saved, deleted, made private): `foodUsage` counts again on its next read */
export function foodUsesChanged({ db }: DbCtx): void {
  usageCache.delete(db);
}

/**
 * How many recipes use each food, for the order of suggestions. Like "Not matched yet", private and household
 * recipes count only once at least `privateNameMinPeople` people use the food, so the numbers tell nothing about one person.
 */
export function foodUsage(ctx: DbCtx): FoodUsage {
  const catalog = getCatalog(ctx);
  const cached = usageCache.get(ctx.db);
  if (cached?.catalogVersion === catalog.version) return cached;
  // The rows may still be of the list before an admin's change, which are matched again a moment later
  refreshRecipeFoods(ctx);
  const rows = ctx.db
    .select({ foodId: recipeFoods.foodId, isPublic: sql<number>`${recipes.visibility} = 'public'`, recipes: sql<number>`count(*)`, people: countDistinct(recipes.ownerId) })
    .from(recipeFoods)
    .innerJoin(recipes, eq(recipes.id, recipeFoods.recipeId))
    .groupBy(recipeFoods.foodId, sql`${recipes.visibility} = 'public'`)
    .all();
  const uses = new Map<string, number>();
  for (const row of rows) {
    if (row.isPublic || row.people >= privateNameMinPeople) uses.set(row.foodId, (uses.get(row.foodId) ?? 0) + row.recipes);
  }
  const version = createHash("sha256").update(catalog.version).update(JSON.stringify([...uses].sort())).digest("hex").slice(0, 20);
  const usage = { uses, version, catalogVersion: catalog.version };
  usageCache.set(ctx.db, usage);
  return usage;
}

/** The catalog version the `recipe_foods` rows were last built for */
export const foodsMatchedKey = "foodsMatchedVersion";

/** Goes up whenever `recipeFoodRows` stores something new, so every recipe's rows are built again */
const recipeFoodRowsVersion = 3;

/** What `foodsMatchedKey` holds once the rows are built for the catalog */
export const matchedValueOf = (catalog: Catalog) => `${catalog.version}/${recipeFoodRowsVersion}`;

/**
 * Matches every recipe again when the food list changed since the rows were built: after an update brings a new
 * built-in list (the first time, this fills `recipe_foods` for recipes that existed before foods), and after an
 * admin changed a food (a moment later, see `foodListChanged`). Code that reads `recipe_foods` calls it first; it
 * returns at once when the rows are current. Returns how many recipes were matched; 0 when nothing changed.
 */
export function refreshRecipeFoods(ctx: DbCtx): number {
  const { db } = ctx;
  const catalog = getCatalog(ctx);
  const stored = db.select().from(instanceSettings).where(eq(instanceSettings.key, foodsMatchedKey)).get();
  if (stored && JSON.parse(stored.value) === matchedValueOf(catalog)) return 0;
  let matched = 0;
  db.transaction((tx) => {
    tx.delete(recipeFoods).run();
    for (const batch of recipesInBatches(tx)) {
      const rows = batch.flatMap((recipe) => recipeFoodRows(catalog, recipe.id, recipe));
      for (let start = 0; start < rows.length; start += recipeBatchSize) {
        tx.insert(recipeFoods).values(rows.slice(start, start + recipeBatchSize)).run();
      }
      matched += batch.length;
    }
    const value = JSON.stringify(matchedValueOf(catalog));
    tx.insert(instanceSettings).values({ key: foodsMatchedKey, value }).onConflictDoUpdate({ target: instanceSettings.key, set: { value } }).run();
  });
  foodUsesChanged(ctx);
  return matched;
}

/**
 * The foods each recipe counts for matching against what is at home (rows that are not `small`), in the order of the
 * rows. Matches the recipes again first when the food list changed; a caller that already did (see
 * `refreshRecipeFoods`) passes `refreshed`.
 */
export function countedFoodsOf(ctx: DbCtx, recipeIds: readonly string[], refreshed = false): Map<string, string[]> {
  if (!refreshed) refreshRecipeFoods(ctx);
  const foods = new Map<string, string[]>();
  for (let start = 0; start < recipeIds.length; start += recipeBatchSize) {
    const rows = ctx.db.select({ recipeId: recipeFoods.recipeId, foodId: recipeFoods.foodId }).from(recipeFoods).where(and(eq(recipeFoods.small, false), inArray(recipeFoods.recipeId, recipeIds.slice(start, start + recipeBatchSize)))).all();
    for (const row of rows) {
      const list = foods.get(row.recipeId);
      if (list) list.push(row.foodId);
      else foods.set(row.recipeId, [row.foodId]);
    }
  }
  return foods;
}

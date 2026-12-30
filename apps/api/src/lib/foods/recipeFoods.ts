import type { FoodContent } from "@risu/shared/foods/contents";
import type { Food } from "@risu/shared/foods/foodData";
import type { Ingredient, LinkedFood, RecipeInput } from "@risu/shared/recipe";
import type { DbCtx } from "../../context";
import type { Db, Tx } from "../../db/connection";
import type { Catalog } from "./catalog";
import { createHash } from "node:crypto";
import { gramsOf } from "@risu/shared/foods/grams";
import { foodOfIngredient, withFood } from "@risu/shared/foods/linkRules";
import { isCountedLine } from "@risu/shared/foods/pantry";
import { foodNameIn, foodPictureName } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { roundTo } from "@risu/shared/units";
import { and, countDistinct, eq, inArray, sql } from "drizzle-orm";
import { instanceSettings, recipeContents, recipeFoods, recipes } from "../../db/schema";
import { getCatalog } from "./catalog";
import { recipeBatchSize, recipesInBatches } from "./recipeBatches";
import { contentsOfRecipe } from "./recipeContents";
import { privateNameMinPeople } from "./unmatched";

type RecipeIngredients = Pick<RecipeInput, "language" | "ingredientCategories">;

interface Link {
  ingredient: Ingredient;
  food: Food;
  chosen: boolean;
}

export function linksOf(catalog: Catalog, recipe: RecipeIngredients): Link[] {
  return recipe.ingredientCategories.flatMap((group) =>
    group.ingredients.flatMap((ingredient) => {
      const linked = foodOfIngredient(catalog, ingredient, recipe.language);
      return linked ? [{ ingredient, ...linked }] : [];
    })
  );
}

export function ingredientFoodsOf(catalog: Catalog, recipe: RecipeIngredients, links = linksOf(catalog, recipe)): Record<string, LinkedFood> {
  return Object.fromEntries(links.map(({ ingredient, food, chosen }) => [ingredient.id, { id: food.id, name: foodNameIn(food, recipe.language), image: foodPictureName(food), aisle: food.aisle, chosen }]));
}

/** Unknown chosen foods are dropped so the name is matched again; merged ids become new ones */
export function withKnownFoods<T extends RecipeIngredients>(catalog: Catalog, recipe: T): T {
  const known = (ingredient: Ingredient): Ingredient => {
    if (ingredient.food === undefined || ingredient.food === noFood) return ingredient;
    const id = catalog.resolveId(ingredient.food);
    if (id === ingredient.food && catalog.byId.has(id)) return ingredient;
    return withFood(ingredient, catalog.byId.has(id) ? id : undefined);
  };
  return { ...recipe, ingredientCategories: recipe.ingredientCategories.map((group) => ({ ...group, ingredients: group.ingredients.map(known) })) };
}

/** One row per food; grams null if any amount is unknown, `small` if no line counts (`isCountedLine`) */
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

const recipeContentRows = (catalog: Catalog, recipeId: string, recipe: RecipeIngredients) => contentsOfRecipe(catalog, recipe).map((content) => ({ recipeId, content }));

/** Rebuilds the recipe's `recipe_foods` and `recipe_contents` rows; call inside the transaction that saves the recipe */
export function writeRecipeFoods(tx: Tx, catalog: Catalog, recipeId: string, recipe: RecipeIngredients): void {
  tx.delete(recipeFoods).where(eq(recipeFoods.recipeId, recipeId)).run();
  const rows = recipeFoodRows(catalog, recipeId, recipe);
  if (rows.length > 0) tx.insert(recipeFoods).values(rows).run();
  tx.delete(recipeContents).where(eq(recipeContents.recipeId, recipeId)).run();
  const contents = recipeContentRows(catalog, recipeId, recipe);
  if (contents.length > 0) tx.insert(recipeContents).values(contents).run();
}

/** `recipe` is what gets stored; `write` must run inside the save transaction */
export function recipeFoodsForSave<T extends RecipeIngredients>(ctx: DbCtx, recipe: T): { catalog: Catalog; recipe: T; write: (tx: Tx, recipeId: string) => void } {
  const catalog = getCatalog(ctx);
  const known = withKnownFoods(catalog, recipe);
  return { catalog, recipe: known, write: (tx, recipeId) => writeRecipeFoods(tx, catalog, recipeId, known) };
}

interface FoodUsage {
  uses: Map<string, number>;
  version: string;
}

/** Cached until a recipe changes */
const usageCache = new WeakMap<Db, FoodUsage & { catalogVersion: string }>();

/** Call after a recipe changed (saved, deleted, made private): `foodUsage` counts again on its next read */
export function foodUsesChanged({ db }: DbCtx): void {
  usageCache.delete(db);
}

/** Private and household recipes count only from `privateNameMinPeople` users, so counts reveal no one */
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

/** The catalog version the `recipe_foods` and `recipe_contents` rows were last built for */
export const foodsMatchedKey = "foodsMatchedVersion";

/** Goes up whenever `recipeFoodRows` or `contentsOfRecipe` finds something new, so every recipe's rows are built again */
const recipeFoodRowsVersion = 4;

export const matchedValueOf = (catalog: Catalog) => `${catalog.version}/${recipeFoodRowsVersion}`;

/** Call before reading `recipe_foods` or `recipe_contents`; rematches all if the food list changed. Returns how many recipes */
export function refreshRecipeFoods(ctx: DbCtx): number {
  const { db } = ctx;
  const catalog = getCatalog(ctx);
  const stored = db.select().from(instanceSettings).where(eq(instanceSettings.key, foodsMatchedKey)).get();
  if (stored && JSON.parse(stored.value) === matchedValueOf(catalog)) return 0;
  let matched = 0;
  db.transaction((tx) => {
    tx.delete(recipeFoods).run();
    tx.delete(recipeContents).run();
    for (const batch of recipesInBatches(tx)) {
      const rows = batch.flatMap((recipe) => recipeFoodRows(catalog, recipe.id, recipe));
      for (let start = 0; start < rows.length; start += recipeBatchSize) {
        tx.insert(recipeFoods).values(rows.slice(start, start + recipeBatchSize)).run();
      }
      const contents = batch.flatMap((recipe) => recipeContentRows(catalog, recipe.id, recipe));
      for (let start = 0; start < contents.length; start += recipeBatchSize) {
        tx.insert(recipeContents).values(contents.slice(start, start + recipeBatchSize)).run();
      }
      matched += batch.length;
    }
    const value = JSON.stringify(matchedValueOf(catalog));
    tx.insert(instanceSettings).values({ key: foodsMatchedKey, value }).onConflictDoUpdate({ target: instanceSettings.key, set: { value } }).run();
  });
  foodUsesChanged(ctx);
  return matched;
}

/** Non-`small` foods per recipe in row order; pass `refreshed` if `refreshRecipeFoods` already ran */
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

/** What the recipes contain, without those that contain nothing known */
export function storedContentsOf(ctx: DbCtx, recipeIds: readonly string[]): Map<string, Set<FoodContent>> {
  refreshRecipeFoods(ctx);
  const contents = new Map<string, Set<FoodContent>>();
  for (let start = 0; start < recipeIds.length; start += recipeBatchSize) {
    for (const row of ctx.db.select().from(recipeContents).where(inArray(recipeContents.recipeId, recipeIds.slice(start, start + recipeBatchSize))).all()) {
      contents.set(row.recipeId, (contents.get(row.recipeId) ?? new Set()).add(row.content));
    }
  }
  return contents;
}

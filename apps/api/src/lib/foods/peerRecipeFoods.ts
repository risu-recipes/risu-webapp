import type { FoodContent } from "@risu/shared/foods/contents";
import type { Ingredient, RecipeInput } from "@risu/shared/recipe";
import type { DbCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Catalog } from "./catalog";
import { eq, inArray } from "drizzle-orm";
import { chunksOf } from "../../db/chunksOf";
import { peerRecipes, sourceRecipes } from "../../db/schema";
import { getCatalog } from "./catalog";
import { recipeBatchSize } from "./recipeBatches";
import { contentsOfRecipe } from "./recipeContents";
import { recipeFoodRows } from "./recipeFoods";

type RecipeIngredients = Pick<RecipeInput, "language" | "ingredientCategories">;

export interface ReadFoods {
  contents: ReadonlySet<FoodContent>;
  /** The counted ones (see `isCountedLine`) */
  foods: readonly string[];
}

export function readFoodsOf(catalog: Catalog, recipe: RecipeIngredients): ReadFoods {
  return { contents: new Set(contentsOfRecipe(catalog, recipe)), foods: recipeFoodRows(catalog, "", recipe).filter(({ small }) => !small).map(({ foodId }) => foodId) };
}

/** The list of another server only has names, so every one counts */
const withNames = (language: string, names: readonly string[]): RecipeIngredients => ({
  language,
  ingredientCategories: [{ name: "", ingredients: names.map((name, index): Ingredient => ({ id: `${index}`, name, amount: 1, unit: "" })) }],
});

/** Kept while the food list and the recipe stay the same; made again after a restart */
const cache = new WeakMap<Db, { catalogVersion: string; recipes: Map<number, ReadFoods & { version: string }> }>();

/** By row id of `peer_recipes` */
export function peerRecipeFoods(ctx: DbCtx, rows: readonly { id: number; version: string }[]): ReadonlyMap<number, ReadFoods> {
  const { db } = ctx;
  const catalog = getCatalog(ctx);
  const cached = cache.get(db);
  const known = cached?.catalogVersion === catalog.version ? cached.recipes : new Map<number, ReadFoods & { version: string }>();
  const wanted = new Set(rows.map(({ id }) => id));
  // Rows that are gone, or hidden for now
  for (const id of known.keys()) {
    if (!wanted.has(id)) known.delete(id);
  }
  const changed = rows.filter(({ id, version }) => known.get(id)?.version !== version).map(({ id }) => id);
  for (const ids of chunksOf(changed, recipeBatchSize)) {
    const read = db
      .select({ id: peerRecipes.id, version: peerRecipes.version, entry: peerRecipes.entry, recipe: sourceRecipes.recipe })
      .from(peerRecipes)
      .leftJoin(sourceRecipes, eq(sourceRecipes.id, peerRecipes.id))
      .where(inArray(peerRecipes.id, ids))
      .all();
    for (const { id, version, entry, recipe } of read) known.set(id, { version, ...readFoodsOf(catalog, recipe ?? withNames(entry.language, entry.ingredients)) });
  }
  cache.set(db, { catalogVersion: catalog.version, recipes: known });
  return known;
}

import type { ContentReader } from "@risu/shared/foods/contentReader";
import type { FoodContent } from "@risu/shared/foods/contents";
import type { FoodStatus } from "@risu/shared/foods/foodApi";
import type { Food } from "@risu/shared/foods/foodData";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { DbCtx } from "../../context";
import type { FoodRow } from "../../db/schema";
import type { BuiltInFoods } from "./builtInFoods";
import { createHash } from "node:crypto";
import { createContentReader } from "@risu/shared/foods/contentReader";
import { namesOf } from "@risu/shared/foods/foodData";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { createFoodMatcher, matcherVersion } from "@risu/shared/foods/matcher";
import { foodNameKey } from "@risu/shared/foods/normalize";
import { foodNameIn } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { foods as foodsTable } from "../../db/schema";
import { builtInFoods } from "./builtInFoods";

export interface CatalogFood {
  food: Food;
  status: FoodStatus;
  deleted: boolean;
}

/** Built-in file overlaid with admin changes and own foods */
export interface Catalog extends FoodIndex<Food> {
  /** Every food, deleted ones included, built-in ones in file order and then own ones */
  all: CatalogFood[];
  /** The foods that can be linked (not deleted), by id, and in list order */
  byId: Map<string, Food>;
  foods: Food[];
  /** The id a food has now: old ids of merged foods point to the new one */
  resolveId: (id: string) => string;
  /** Skips deleted parents. Always pass this same function as `ParentOf`: pantry.ts caches families by it */
  parentOf: (foodId: string) => string | null;
  /** Allergens and animal products of a food, deleted or not: its own or its nearest parent's. Null is not checked yet */
  containsOf: (foodId: string) => FoodContent[] | null;
  /** What an ingredient contains by every food its text names */
  readContents: ContentReader;
  /** `foodNameKey` to food id, including shown names where a food has none; ambiguous words are "none" */
  nameOwners: Record<FoodLanguageCode, Map<string, string>>;
  /** Changes whenever the list does (the built-in file or an admin's change) and when the matching rules do */
  version: string;
  builtIn: BuiltInFoods;
}

/** Without own contents a changed food keeps the built-in ones; foods saved by older versions lack the field */
const withContents = (data: Food, builtIn?: Food): Food => ({ ...data, contains: data.contains ?? builtIn?.contains ?? null });

/** One catalog per database (tests run many), built on first use and dropped when an admin changes a food */
const cache = new WeakMap<object, Catalog>();

export function buildCatalog(builtIn: BuiltInFoods, rows: FoodRow[]): Catalog {
  const overlay = new Map(rows.map((row) => [row.id, row]));
  const all: CatalogFood[] = builtIn.foods.map((food) => {
    const row = overlay.get(food.id);
    return row ? { food: row.data ? withContents(row.data, food) : food, status: row.data ? "changed" : "builtIn", deleted: row.deleted } : { food, status: "builtIn", deleted: false };
  });
  const builtInIds = new Set(builtIn.foods.map((food) => food.id));
  for (const row of rows) {
    // A changed food the file no longer has stays as the admin's own
    if (!builtInIds.has(row.id) && row.data) all.push({ food: withContents(row.data), status: row.kind === "own" ? "own" : "changed", deleted: row.deleted });
  }
  const foods = all.filter((entry) => !entry.deleted).map((entry) => entry.food);
  const version = createHash("sha256")
    .update(builtIn.hash)
    .update(String(matcherVersion))
    .update(JSON.stringify([...rows].sort((a, b) => a.id.localeCompare(b.id)).map((row) => [row.id, row.kind, row.deleted, row.data])))
    .digest("hex")
    .slice(0, 16);
  const nameOwners = Object.fromEntries(
    foodLanguages.map((language) => {
      const owners = new Map((builtIn.ambiguous[language] ?? []).map((word) => [foodNameKey(word), noFood]));
      const claim = (food: Food, names: string[]) => {
        for (const key of names.map(foodNameKey)) {
          if (!owners.has(key)) owners.set(key, food.id);
        }
      };
      for (const food of foods) claim(food, namesOf(food.names[language]));
      for (const food of foods.filter(({ names }) => !names[language])) claim(food, [foodNameIn(food, language)]);
      return [language, owners];
    })
  ) as Catalog["nameOwners"];
  const byId = new Map(foods.map((food) => [food.id, food]));
  const resolveId = (id: string) => builtIn.aliases[id] ?? id;
  const matcher = createFoodMatcher(foods, builtIn.ambiguous, builtIn.hints);
  const containsOf = contentsOf(all, resolveId);
  return {
    all,
    byId,
    foods,
    matcher,
    resolveId,
    parentOf: parentsOf(all, byId, resolveId),
    containsOf,
    readContents: createContentReader(matcher.indexes, containsOf),
    nameOwners,
    version,
    builtIn,
  };
}

function parentsOf(all: CatalogFood[], byId: Map<string, Food>, resolveId: (id: string) => string): Catalog["parentOf"] {
  const any = new Map(all.map((entry) => [entry.food.id, entry.food]));
  const parents = new Map<string, string>();
  for (const food of byId.values()) {
    const seen = new Set([food.id]);
    let parent = food.parent === null ? null : resolveId(food.parent);
    while (parent !== null && !byId.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      const next = any.get(parent)?.parent ?? null;
      parent = next === null ? null : resolveId(next);
    }
    if (parent !== null && byId.has(parent) && parent !== food.id) parents.set(food.id, parent);
  }
  return (id) => parents.get(resolveId(id)) ?? null;
}

/** A deleted parent still says what its children contain */
function contentsOf(all: CatalogFood[], resolveId: (id: string) => string): Catalog["containsOf"] {
  const any = new Map(all.map((entry) => [entry.food.id, entry.food]));
  return (id) => {
    const seen = new Set<string>();
    let food = any.get(resolveId(id));
    while (food && food.contains === null && food.parent !== null && !seen.has(food.id)) {
      seen.add(food.id);
      food = any.get(resolveId(food.parent));
    }
    return food?.contains ?? null;
  };
}

export function getCatalog({ db }: DbCtx): Catalog {
  let catalog = cache.get(db);
  if (!catalog) {
    catalog = buildCatalog(builtInFoods(), db.select().from(foodsTable).all());
    cache.set(db, catalog);
  }
  return catalog;
}

/** Call after every change of the foods table */
export function invalidateCatalog({ db }: DbCtx): void {
  cache.delete(db);
}

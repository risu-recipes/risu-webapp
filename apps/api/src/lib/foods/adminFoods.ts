import type { ApiErrorIssue } from "@risu/shared/errors";
import type { AdminFood, AdminFoodFilter, AdminFoodListQuery, AdminFoodPage, AdminFoodSummary, FoodInput } from "@risu/shared/foods/foodApi";
import type { Food } from "@risu/shared/foods/foodData";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { DbCtx, NotifyCtx } from "../../context";
import type { Catalog, CatalogFood } from "./catalog";
import { isDeepStrictEqual } from "node:util";
import { sortContents } from "@risu/shared/foods/contents";
import { adminFoodFilters } from "@risu/shared/foods/foodApi";
import { namesOf } from "@risu/shared/foods/foodData";
import { fallbackFoodLanguage, foodLanguages } from "@risu/shared/foods/foodLanguage";
import { foodNameKey, sameFoodName } from "@risu/shared/foods/normalize";
import { foodNameIn, mapNames, nameContaining, namesIn } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { foldText } from "@risu/shared/text";
import { eq } from "drizzle-orm";
import { foods } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { getCatalog } from "./catalog";
import { foodListChanged } from "./foodChanges";

const shownBy: Record<AdminFoodFilter, (entry: CatalogFood, catalog: Catalog) => boolean> = {
  all: (entry) => !entry.deleted,
  own: (entry) => !entry.deleted && entry.status === "own",
  changed: (entry) => !entry.deleted && entry.status === "changed",
  deleted: (entry) => entry.deleted,
  unchecked: (entry, catalog) => !entry.deleted && catalog.containsOf(entry.food.id) === null,
};

const allNames = (food: Food) => foodLanguages.flatMap((language) => namesOf(food.names[language]));

function toSummary(catalog: Catalog, { food, status, deleted }: CatalogFood): AdminFoodSummary {
  return { id: food.id, names: mapNames(food.names, ({ name }) => ({ name })), aisle: food.aisle, contains: catalog.containsOf(food.id), status, deleted };
}

/** Searches every language, sorts by the admin's language */
export function listAdminFoods(ctx: DbCtx, query: AdminFoodListQuery): AdminFoodPage {
  const catalog = getCatalog(ctx);
  const counts = Object.fromEntries(adminFoodFilters.map((filter) => [filter, catalog.all.filter((entry) => shownBy[filter](entry, catalog)).length])) as AdminFoodPage["counts"];
  const search = foldText(query.q ?? "").trim();
  const collator = new Intl.Collator(query.language, { sensitivity: "base" });
  const found = catalog.all
    .filter((entry) => shownBy[query.filter](entry, catalog))
    .flatMap((entry) => {
      const match = search ? nameContaining(entry.food, search, query.language) : {};
      return match ? [{ ...toSummary(catalog, entry), ...match }] : [];
    })
    .sort((a, b) => collator.compare(foodNameIn(a, query.language), foodNameIn(b, query.language)));
  const start = (query.page - 1) * query.pageSize;
  return {
    items: found.slice(start, start + query.pageSize),
    total: found.length,
    page: query.page,
    pageSize: query.pageSize,
    counts,
  };
}

function entryOf(catalog: Catalog, id: string): CatalogFood {
  const entry = catalog.all.find((candidate) => candidate.food.id === id);
  if (!entry) throw new CodedHttpException(404, "not_found", "No such food");
  return entry;
}

const builtInOf = (catalog: Catalog, id: string) => catalog.builtIn.foods.find((food) => food.id === id);

function toAdminFood(catalog: Catalog, { food, status, deleted }: CatalogFood): AdminFood {
  const parent = food.parent === null ? undefined : catalog.all.find((candidate) => candidate.food.id === food.parent);
  return { food, status, deleted, builtIn: builtInOf(catalog, food.id) ?? null, parent: parent ? toSummary(catalog, parent) : null };
}

export function getAdminFood(ctx: DbCtx, id: string): AdminFood {
  const catalog = getCatalog(ctx);
  return toAdminFood(catalog, entryOf(catalog, id));
}

/** Two foods with one name would make matching depend on their order, so a name of another food is refused */
function assertNamesFree(catalog: Catalog, food: Food): void {
  const issues: ApiErrorIssue[] = foodLanguages.flatMap((language) => {
    const owners = catalog.nameOwners[language];
    return namesOf(food.names[language]).flatMap((name, index) => {
      const owner = owners.get(foodNameKey(name)) ?? food.id;
      // In the order of `namesOf`, as the paths of the body
      const field = index === 0 ? ["name"] : index === 1 ? ["plural"] : ["spellings", index - 2];
      return owner === food.id ? [] : [{ path: ["names", language, ...field], message: owner === noFood ? `"${name}" is ambiguous` : `"${name}" is a name of ${owner}` }];
    });
  });
  if (issues.length > 0) {
    throw new CodedHttpException(409, "food_name_taken", "Another food already has one of these names", issues);
  }
}

/** Max parent depth (red onion, onion, allium), as `foodListProblems` checks for built-ins */
const maxParentDepth = 2;

/** A deleted parent is kept while unchanged, so children stay editable. No cycles or depth over `maxParentDepth` */
function assertParent(catalog: Catalog, food: Food, { keepsDeletedParent }: { keepsDeletedParent: boolean }): void {
  const refuse = (message: string) => new CodedHttpException(400, "validation_failed", message);
  if (food.parent !== null && !catalog.byId.has(food.parent)) {
    const deleted = keepsDeletedParent && catalog.all.some((entry) => entry.deleted && entry.food.id === food.parent);
    if (!deleted) throw refuse("The parent must be another food");
  }
  const parents = new Map(catalog.all.map((entry) => [entry.food.id, entry.food.parent]));
  parents.set(food.id, food.parent);
  for (const start of parents.keys()) {
    const chain = [start];
    for (let parent = parents.get(start); parent != null && parents.has(parent); parent = parents.get(parent)) {
      if (chain.includes(parent)) {
        if (chain.includes(food.id)) throw refuse("The parent must be another food");
        break;
      }
      chain.push(parent);
      if (chain.length > maxParentDepth + 1) break;
    }
    if (chain.includes(food.id) && chain.length > maxParentDepth + 1) throw refuse("A food can be at most two levels below another");
  }
}

function checked(catalog: Catalog, food: Food, keepsDeletedParent = false): Food {
  assertParent(catalog, food, { keepsDeletedParent });
  assertNamesFree(catalog, food);
  return food;
}

const randomSuffix = () => crypto.randomUUID().replaceAll("-", "").slice(0, 6);

/** Kebab-case like built-in ids, random suffix against collisions */
export function newFoodId(name: string): string {
  const slug = foldText(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return `${slug || "food"}-${randomSuffix()}`;
}

export function createFood(ctx: NotifyCtx, actorId: string, input: FoodInput): AdminFood {
  const catalog = getCatalog(ctx);
  const food = checked(catalog, { ...input, id: newFoodId(foodNameIn(input, fallbackFoodLanguage)) });
  ctx.db.insert(foods).values({ id: food.id, kind: "own", data: food, createdBy: actorId }).run();
  foodListChanged(ctx);
  return getAdminFood(ctx, food.id);
}

/** Contents that match the built-in ones are not kept, so a later correction in the built-in list still arrives */
function ownContents(contains: Food["contains"], builtIn: Food | undefined): Food["contains"] {
  return builtIn?.contains && contains && isDeepStrictEqual(contains, sortContents(builtIn.contains)) ? null : contains;
}

/** A built-in food is changed as an admin override that reset removes */
export function updateFood(ctx: NotifyCtx, actorId: string, id: string, input: FoodInput): AdminFood {
  const catalog = getCatalog(ctx);
  const entry = entryOf(catalog, id);
  const food = checked(catalog, { ...input, id, contains: ownContents(input.contains, builtInOf(catalog, id)) }, input.parent === entry.food.parent);
  const now = new Date();
  ctx.db
    .insert(foods)
    .values({ id, kind: entry.status === "own" ? "own" : "builtIn", data: food, deleted: entry.deleted, createdBy: actorId, updatedAt: now })
    .onConflictDoUpdate({ target: foods.id, set: { data: food, updatedAt: now } })
    .run();
  foodListChanged(ctx);
  return getAdminFood(ctx, id);
}

/** Existing spelling: no change. A language without names keeps the name the food was shown by */
export function addFoodSpelling(ctx: NotifyCtx, actorId: string, id: string, language: FoodLanguageCode, spelling: string): AdminFood {
  const { food } = entryOf(getCatalog(ctx), id);
  if (allNames(food).some((name) => sameFoodName(name, spelling))) return getAdminFood(ctx, id);
  const { id: _id, ...rest } = food;
  const names = food.names[language] ?? { ...namesIn(food.names, language), spellings: [] };
  return updateFood(ctx, actorId, id, { ...rest, names: { ...food.names, [language]: { ...names, spellings: [...names.spellings, spelling] } } });
}

/** Built-ins are only marked deleted; own foods cannot come back, so their children lose the parent and keep what they contained */
export function deleteFood(ctx: NotifyCtx, actorId: string, id: string): void {
  const catalog = getCatalog(ctx);
  const entry = entryOf(catalog, id);
  if (entry.status === "own") {
    const now = new Date();
    ctx.db.transaction((tx) => {
      tx.delete(foods).where(eq(foods.id, id)).run();
      // Built-in foods never name an own food as parent
      for (const { food } of catalog.all.filter((child) => child.food.parent === id && child.status !== "builtIn")) {
        const contains = ownContents(catalog.containsOf(food.id), builtInOf(catalog, food.id));
        tx.update(foods).set({ data: { ...food, parent: null, contains }, updatedAt: now }).where(eq(foods.id, food.id)).run();
      }
    });
  } else {
    const now = new Date();
    ctx.db
      .insert(foods)
      .values({ id, kind: "builtIn", data: null, deleted: true, createdBy: actorId, updatedAt: now })
      .onConflictDoUpdate({ target: foods.id, set: { deleted: true, updatedAt: now } })
      .run();
  }
  foodListChanged(ctx);
}

/** The food that comes back must not share a name with one added or changed since it was deleted */
export function restoreFood(ctx: NotifyCtx, id: string): AdminFood {
  const catalog = getCatalog(ctx);
  const entry = entryOf(catalog, id);
  if (!entry.deleted) return getAdminFood(ctx, id);
  checked(catalog, entry.food, true);
  if (entry.status === "builtIn") ctx.db.delete(foods).where(eq(foods.id, id)).run();
  else ctx.db.update(foods).set({ deleted: false, updatedAt: new Date() }).where(eq(foods.id, id)).run();
  foodListChanged(ctx);
  return getAdminFood(ctx, id);
}

/** Removes the admin's override or deletion, unless another food now has one of its names */
export function resetFood(ctx: NotifyCtx, id: string): AdminFood {
  const catalog = getCatalog(ctx);
  const entry = entryOf(catalog, id);
  const builtIn = builtInOf(catalog, id);
  if (!builtIn) throw new CodedHttpException(400, "validation_failed", "Only built-in foods can be reset");
  if (entry.status !== "builtIn" || entry.deleted) {
    checked(catalog, builtIn, true);
    ctx.db.delete(foods).where(eq(foods.id, id)).run();
    foodListChanged(ctx);
  }
  return getAdminFood(ctx, id);
}

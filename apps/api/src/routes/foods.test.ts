import type { AdminFood, AdminFoodPage, FoodNamesList, UnmatchedFoodNameCount, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import type { Food, UsdaFood } from "@risu/shared/foods/foodData";
import type { Recipe } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { gunzipSync } from "node:zlib";
import { foodNameIn } from "@risu/shared/foods/search";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { foods as foodRows, instanceSettings, recipeContents, recipeFoods } from "../db/schema";
import { builtInFoods } from "../lib/foods/builtInFoods";
import { getCatalog } from "../lib/foods/catalog";
import { foodListChanged, recipeFoodsRefreshTiming } from "../lib/foods/foodChanges";
import { foodsMatchedKey, matchedValueOf, refreshRecipeFoods } from "../lib/foods/recipeFoods";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { waitFor } from "../test/timing";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;
let alice: TestUser;

beforeEach(async () => {
  test = createTestContext();
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx);
  alice = await createTestUser(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

/** Picks a built-in food its own English plural links to, so the tests hold for the sample and the real food list */
function linkedByPlural(extra: (food: Food) => boolean = () => true): Food {
  const { matcher } = getCatalog(test.ctx);
  const found = builtInFoods().foods.find((food) => extra(food) && matcher.match(food.names.en!.plural, "en")?.foodId === food.id);
  if (!found) throw new Error("No such food in the built-in list");
  return found;
}

const ingredients = (...items: Record<string, unknown>[]) => [{ name: "", ingredients: items }];
/** Matches the foods first, as every reader does, so an admin's change is applied */
const rowsOf = (recipeId: string) => {
  refreshRecipeFoods(test.ctx);
  return test.ctx.db.select().from(recipeFoods).where(eq(recipeFoods.recipeId, recipeId)).all();
};
const matchedVersion = () => {
  const row = test.ctx.db.select().from(instanceSettings).where(eq(instanceSettings.key, foodsMatchedKey)).get();
  return row ? (JSON.parse(row.value) as string) : undefined;
};
const usesOf = async (foodId: string) => ((await jsonOf(await call(app, alice, "/foods"))) as FoodNamesList).foods.find((entry) => entry.id === foodId)?.uses;
const createOwn = async (names: Record<string, unknown>, parent: string | null = null) => {
  const response = await call(app, admin, "/admin/foods", { body: { names, parent } });
  return { response, food: response.ok ? ((await jsonOf(response)) as AdminFood).food : undefined };
};
const putFood = (food: Food, patch: Partial<Food> = {}) => {
  const { id, ...fields } = { ...food, ...patch };
  return call(app, admin, `/admin/foods/${id}`, { method: "PUT", body: fields });
};
const getRecipe = async (user: TestUser, id: string) => (await jsonOf(await call(app, user, `/recipes/${id}`))) as Recipe;
const unknownName = "Zzyzx paste";

describe("the food names list", () => {
  it("lists every food with its names, picture and aisle, and the words that never link", async () => {
    const response = await call(app, alice, "/foods");
    expect(response.status).toBe(200);
    const list = (await jsonOf(response)) as FoodNamesList;
    expect(list.foods.length).toBe(builtInFoods().foods.length);
    const first = builtInFoods().foods[0];
    expect(list.foods[0]).toEqual({ id: first.id, names: first.names, parent: first.parent, image: first.image, aisle: first.aisle, contains: getCatalog(test.ctx).containsOf(first.id), uses: 0 });
    expect(list.ambiguous).toEqual(builtInFoods().ambiguous);
  });

  it("answers 304 to its own ETag and a new one once a recipe uses a food publicly", async () => {
    const first = await call(app, alice, "/foods");
    const etag = first.headers.get("ETag")!;
    expect(first.headers.get("Cache-Control")).toBe("private, no-cache");
    expect((await call(app, alice, "/foods", { headers: { "If-None-Match": etag } })).status).toBe(304);
    const food = linkedByPlural();
    const recipe = await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ name: food.names.en!.plural }) });
    const changed = await call(app, alice, "/foods", { headers: { "If-None-Match": etag } });
    expect(changed.status).toBe(200);
    const list = (await jsonOf(changed)) as FoodNamesList;
    expect(list.foods.find((entry) => entry.id === food.id)?.uses).toBe(1);
    // The counts are kept until a recipe changes, so deleting it counts again
    expect((await call(app, alice, "/foods", { headers: { "If-None-Match": changed.headers.get("ETag")! } })).status).toBe(304);
    expect((await call(app, alice, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(await usesOf(food.id)).toBe(0);
  });

  it("is sent gzip-compressed to clients that take it, compressed once per version, and plain to the others", async () => {
    const plain = await call(app, alice, "/foods");
    expect(plain.headers.get("Content-Encoding")).toBeNull();
    expect(plain.headers.get("Vary")).toContain("Accept-Encoding");
    const plainBytes = new Uint8Array(await plain.arrayBuffer());

    const zipped = await call(app, alice, "/foods", { headers: { "Accept-Encoding": "br, gzip;q=0.8" } });
    expect(zipped.status).toBe(200);
    expect(zipped.headers.get("Content-Encoding")).toBe("gzip");
    expect(zipped.headers.get("Vary")).toContain("Accept-Encoding");
    expect(zipped.headers.get("Content-Type")).toContain("application/json");
    expect(zipped.headers.get("ETag")).toBe(plain.headers.get("ETag"));
    const zippedBytes = new Uint8Array(await zipped.arrayBuffer());
    expect(zippedBytes.length).toBeLessThan(plainBytes.length / 3);
    expect(JSON.parse(new TextDecoder().decode(gunzipSync(zippedBytes)))).toEqual(JSON.parse(new TextDecoder().decode(plainBytes)));

    const again = new Uint8Array(await (await call(app, alice, "/foods", { headers: { "Accept-Encoding": "gzip" } })).arrayBuffer());
    expect(again).toEqual(zippedBytes);
    const notModified = await call(app, alice, "/foods", { headers: { "Accept-Encoding": "gzip", "If-None-Match": zipped.headers.get("ETag")! } });
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get("Content-Encoding")).toBeNull();

    expect((await call(app, alice, "/foods", { headers: { "Accept-Encoding": "gzip;q=0, *" } })).headers.get("Content-Encoding")).toBeNull();
  });

  it("counts private recipes only once three people use the food", async () => {
    const food = linkedByPlural();
    const usesNow = async () => ((await jsonOf(await call(app, alice, "/foods"))) as FoodNamesList).foods.find((entry) => entry.id === food.id)?.uses;
    const bob = await createTestUser(test.ctx);
    for (const user of [alice, bob]) await createRecipe(app, user, { ingredientCategories: ingredients({ name: food.names.en!.plural }) });
    expect(await usesNow()).toBe(0);
    await createRecipe(app, admin, { ingredientCategories: ingredients({ name: food.names.en!.plural }) });
    expect(await usesNow()).toBe(3);
  });

  it("needs an account", async () => {
    expect((await call(app, undefined, "/foods")).status).toBe(401);
  });
});

describe("what a recipe contains", () => {
  const contentsOf = (recipeId: string) => {
    refreshRecipeFoods(test.ctx);
    return test.ctx.db.select().from(recipeContents).where(eq(recipeContents.recipeId, recipeId)).all().map((row) => row.content).sort();
  };

  it("is stored when the recipe is saved, changed or copied, and goes with it", async () => {
    const recipe = await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ name: "walnut bread" }) });
    expect(contentsOf(recipe.id)).toEqual(["gluten", "nuts"]);
    const copy = (await jsonOf(await call(app, admin, `/recipes/${recipe.id}/copy`, { method: "POST" }))) as Recipe;
    expect(contentsOf(copy.id)).toEqual(["gluten", "nuts"]);
    expect((await call(app, alice, `/recipes/${recipe.id}`, { method: "PUT", body: { title: "Toast", language: "en", ingredientCategories: ingredients({ name: "butter" }) } })).status).toBe(200);
    expect(contentsOf(recipe.id)).toEqual(["milk"]);
    expect((await call(app, alice, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(contentsOf(recipe.id)).toEqual([]);
  });

  it("follows an admin's change of a food", async () => {
    const recipe = await createRecipe(app, alice, { ingredientCategories: ingredients({ name: "butter" }) });
    await putFood(builtInFoods().foods.find((food) => food.id === "butter")!, { contains: ["milk", "soy"] });
    expect(contentsOf(recipe.id)).toEqual(["milk", "soy"]);
  });
});

describe("the foods of a recipe", () => {
  it("are matched by the ingredient names, with grams in recipe_foods", async () => {
    const food = linkedByPlural((candidate) => candidate.units.piece !== undefined);
    const recipe = await createRecipe(app, alice, { ingredientCategories: ingredients({ id: "a", name: food.names.en!.plural, amount: 2, unit: "" }, { id: "b", name: unknownName, amount: 1 }) });
    expect(recipe.ingredientFoods).toEqual({ a: { id: food.id, name: food.names.en!.name, image: food.image ?? food.names.en!.name, aisle: food.aisle, chosen: false } });
    expect("food" in recipe.ingredientCategories[0].ingredients[0]).toBe(false);
    expect(rowsOf(recipe.id)).toEqual([{ recipeId: recipe.id, foodId: food.id, grams: 2 * food.units.piece!, small: false }]);
  });

  it("show the names in the recipe's language", async () => {
    const food = linkedByPlural();
    const recipe = await createRecipe(app, alice, { language: "de", ingredientCategories: ingredients({ id: "a", name: food.names.de!.plural }) });
    expect(recipe.ingredientFoods.a?.name).toBe(food.names.de!.name);
  });

  it("keep a chosen food, leave out \"none\", and drop ids the server does not know", async () => {
    const [chosen, other] = builtInFoods().foods;
    const recipe = await createRecipe(app, alice, {
      ingredientCategories: ingredients(
        { id: "chosen", name: unknownName, food: chosen.id },
        { id: "none", name: other.names.en!.name, food: "none" },
        { id: "unknown", name: other.names.en!.name, food: "no-such-food" }
      ),
    });
    const foods = recipe.ingredientCategories[0].ingredients.map((ingredient: { food?: string }) => ingredient.food);
    expect(foods).toEqual([chosen.id, "none", undefined]);
    expect(recipe.ingredientFoods.chosen).toEqual({ id: chosen.id, name: chosen.names.en!.name, image: chosen.image ?? chosen.names.en!.name, aisle: chosen.aisle, chosen: true });
    expect(recipe.ingredientFoods.none).toBeUndefined();
    expect(recipe.ingredientFoods.unknown?.chosen ?? false).toBe(false);
    expect(rowsOf(recipe.id).map((row) => row.foodId)).toContain(chosen.id);
  });

  it("refuses a food that is not a food id", async () => {
    const response = await call(app, alice, "/recipes", { body: { title: "Soup", language: "en", ingredientCategories: ingredients({ name: "Salt", food: "Not an id" }) } });
    expect(response.status).toBe(400);
  });

  it("are rebuilt on every save and go with the recipe", async () => {
    const food = linkedByPlural();
    const recipe = await createRecipe(app, alice, { ingredientCategories: ingredients({ name: food.names.en!.plural }) });
    const update = await call(app, alice, `/recipes/${recipe.id}`, { method: "PUT", body: { title: "Soup", language: "en", ingredientCategories: ingredients({ name: unknownName }) } });
    expect(update.status).toBe(200);
    expect(rowsOf(recipe.id)).toEqual([]);
    const again = await call(app, alice, `/recipes/${recipe.id}`, { method: "PUT", body: { title: "Soup", language: "en", ingredientCategories: ingredients({ name: food.names.en!.plural }) } });
    expect(again.status).toBe(200);
    expect(rowsOf(recipe.id).map((row) => row.foodId)).toEqual([food.id]);
    expect((await call(app, alice, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(rowsOf(recipe.id)).toEqual([]);
  });

  it("go along with a copy and show on the shared page, with the nutrition", async () => {
    const food = linkedByPlural();
    const recipe = await createRecipe(app, alice, {
      visibility: "public",
      amountsTo: { amount: 2, unit: "" },
      ingredientCategories: ingredients({ id: "a", name: food.names.en!.plural }, { id: "b", name: "Flour", amount: 300, unit: "g" }),
    });
    const copy = (await jsonOf(await call(app, admin, `/recipes/${recipe.id}/copy`, { method: "POST" }))) as Recipe;
    expect(copy.ingredientFoods.a?.id).toBe(food.id);
    expect(rowsOf(copy.id).map((row) => row.foodId).sort()).toEqual([food.id, "flour"].sort());
    const link = await jsonOf(await call(app, alice, `/recipes/${recipe.id}/share-links`, { body: {} }));
    const shared = await jsonOf(await call(app, undefined, `/shared/${link.token}`));
    expect(shared.ingredientFoods.a?.id).toBe(food.id);
    expect(shared.nutrition).toMatchObject({ per: "serving", counted: 1, total: 1 });
    expect(shared.nutrition).toEqual((await getRecipe(alice, recipe.id)).nutrition);
  });
});

describe("admin foods", () => {
  it("are only for admins", async () => {
    for (const [method, path] of [["GET", "/admin/foods"], ["POST", "/admin/foods"], ["GET", "/admin/foods/unmatched"], ["GET", "/admin/foods/unmatched/count"], ["GET", "/admin/foods/usda?q=onion"]]) {
      expect((await call(app, alice, path, { method, body: method === "POST" ? { names: { en: { name: "Ajvar" } } } : undefined })).status).toBe(403);
      expect((await call(app, undefined, path, { method })).status).toBe(401);
    }
  });

  it("list the foods in the admin's language with counts per filter, and search every language", async () => {
    const page = (await jsonOf(await call(app, admin, "/admin/foods?language=de&pageSize=200"))) as AdminFoodPage;
    const all = builtInFoods().foods;
    expect(page.total).toBe(all.length);
    expect(page.counts).toEqual({ all: all.length, own: 0, changed: 0, deleted: 0, unchecked: 0 });
    const germanNames = page.items.map((item) => item.names.de!.name);
    expect(germanNames).toEqual([...germanNames].sort(new Intl.Collator("de", { sensitivity: "base" }).compare));
    const food = all[0];
    const byGerman = (await jsonOf(await call(app, admin, `/admin/foods?q=${encodeURIComponent(food.names.de!.name)}`))) as AdminFoodPage;
    const byEnglish = (await jsonOf(await call(app, admin, `/admin/foods?q=${encodeURIComponent(food.names.en!.name.toUpperCase())}`))) as AdminFoodPage;
    expect(byGerman.items.map((item) => item.id)).toContain(food.id);
    expect(byEnglish.items.map((item) => item.id)).toContain(food.id);
    expect(byGerman.items.find((item) => item.id === food.id)?.alsoKnownAs).toBe(food.names.de!.name);
    expect(byEnglish.items.find((item) => item.id === food.id)).not.toHaveProperty("alsoKnownAs");
  });

  it("list a food without a name in the admin's language by its English one, else by any it has", async () => {
    await createOwn({ en: { name: "Zzyzx paste" }, de: { name: "Zzyzxpaste" } });
    await createOwn({ de: { name: "Zzyzxbrot" } });
    await createOwn({ en: { name: "Zzyzx roll" } });
    const listed = async (language: string) => ((await jsonOf(await call(app, admin, `/admin/foods?q=zzyzx&language=${language}`))) as AdminFoodPage).items.map((item) => foodNameIn(item, language));
    expect(await listed("de")).toEqual(["Zzyzx roll", "Zzyzxbrot", "Zzyzxpaste"]);
    expect(await listed("en")).toEqual(["Zzyzx paste", "Zzyzx roll", "Zzyzxbrot"]);
  });

  it("can be added with only a name, and recipes that use the name link to it", async () => {
    const recipe = await createRecipe(app, alice, { ingredientCategories: ingredients({ id: "a", name: unknownName }) });
    expect(recipe.ingredientFoods).toEqual({});
    const response = await call(app, admin, "/admin/foods", { body: { names: { de: { name: unknownName } } } });
    expect(response.status).toBe(201);
    const created = (await jsonOf(response)) as AdminFood;
    expect(created.status).toBe("own");
    expect(created.food.id).toMatch(/^zzyzx-paste-[a-z0-9]{6}$/);
    expect(created.food.names).toEqual({ de: { name: unknownName, plural: unknownName, spellings: [] } });
    expect(getCatalog(test.ctx).matcher.match(unknownName, "en")).toMatchObject({ foodId: created.food.id, language: "de" });
    expect((await getRecipe(alice, recipe.id)).ingredientFoods.a?.id).toBe(created.food.id);
    expect(rowsOf(recipe.id).map((row) => row.foodId)).toEqual([created.food.id]);
    const names = (await jsonOf(await call(app, alice, "/foods"))) as FoodNamesList;
    expect(names.foods.map((food) => food.id)).toContain(created.food.id);
    const own = (await jsonOf(await call(app, admin, "/admin/foods?filter=own"))) as AdminFoodPage;
    expect(own.items.map((item) => item.id)).toEqual([created.food.id]);
  });

  it("take what they contain from their parent until they say it themselves, and are not checked without either", async () => {
    const { food: top } = await createOwn({ en: { name: "Zzyzx top" } });
    const { food: child } = await createOwn({ en: { name: "Zzyzx child" } }, top!.id);
    const unchecked = async () => ((await jsonOf(await call(app, admin, "/admin/foods?filter=unchecked"))) as AdminFoodPage);
    const page = await unchecked();
    expect(page.items.map((item) => [item.id, item.contains])).toEqual([[child!.id, null], [top!.id, null]]);
    expect(page.counts.unchecked).toBe(2);

    expect((await putFood(top!, { contains: ["milk", "gluten"] })).status).toBe(200);
    expect((await unchecked()).total).toBe(0);
    const listed = async (id: string) => ((await jsonOf(await call(app, alice, "/foods"))) as FoodNamesList).foods.find((food) => food.id === id)?.contains;
    expect(await listed(child!.id)).toEqual(["gluten", "milk"]);
    const shown = (await jsonOf(await call(app, admin, `/admin/foods/${child!.id}`))) as AdminFood;
    expect([shown.food.contains, shown.parent?.contains]).toEqual([null, ["gluten", "milk"]]);

    expect((await putFood(child!, { contains: [] })).status).toBe(200);
    expect(await listed(child!.id)).toEqual([]);
    expect((await putFood(child!, { contains: ["cheese"] as never })).status).toBe(400);
  });

  it("keep getting corrections of the built-in contents while an admin has not changed them", async () => {
    const butter = builtInFoods().foods.find((food) => food.id === "butter")!;
    const stored = () => test.ctx.db.select().from(foodRows).where(eq(foodRows.id, "butter")).get()?.data?.contains;
    expect((await putFood(butter, { keepsDays: 77 })).status).toBe(200);
    expect(stored()).toBeNull();
    expect(((await jsonOf(await call(app, admin, "/admin/foods/butter"))) as AdminFood).food.contains).toEqual(["milk"]);
    expect((await putFood(butter, { contains: ["soy"] })).status).toBe(200);
    expect(stored()).toEqual(["soy"]);
  });

  it("refuses a name another food has", async () => {
    const taken = builtInFoods().foods[0].names.en!.name;
    const response = await call(app, admin, "/admin/foods", { body: { names: { en: { name: "Something new", spellings: [taken.toUpperCase()] } } } });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toMatchObject({ error: "food_name_taken", issues: [{ path: ["names", "en", "spellings", 0] }] });
    const first = await call(app, admin, "/admin/foods", { body: { names: { en: { name: "Crème de zzyzx" } } } });
    expect(first.status).toBe(201);
    const accentless = await call(app, admin, "/admin/foods", { body: { names: { en: { name: "Something else", spellings: ["creme  de ZZYZX"] } } } });
    expect((await jsonOf(accentless)).error).toBe("food_name_taken");
  });

  it("keep changes of a built-in food as the server's version until they are reset", async () => {
    const food = builtInFoods().foods[0];
    const { id: _id, ...fields } = food;
    const changed = { ...fields, keepsDays: 99, names: { ...food.names, en: { ...food.names.en, spellings: [...food.names.en!.spellings, unknownName] } } };
    const response = await call(app, admin, `/admin/foods/${food.id}`, { method: "PUT", body: changed });
    expect(response.status).toBe(200);
    const saved = (await jsonOf(response)) as AdminFood;
    expect([saved.status, saved.food.keepsDays, saved.builtIn?.keepsDays]).toEqual(["changed", 99, food.keepsDays]);
    expect(getCatalog(test.ctx).matcher.match(unknownName, "en")?.foodId).toBe(food.id);
    const page = (await jsonOf(await call(app, admin, "/admin/foods?filter=changed"))) as AdminFoodPage;
    expect(page.items.map((item) => item.id)).toEqual([food.id]);
    const reset = (await jsonOf(await call(app, admin, `/admin/foods/${food.id}/reset`, { method: "POST" }))) as AdminFood;
    expect([reset.status, reset.food]).toEqual(["builtIn", food]);
    expect(getCatalog(test.ctx).matcher.match(unknownName, "en")).toBeNull();
  });

  it("delete own foods and mark built-in ones, which can be restored; recipes that chose them match again", async () => {
    const food = linkedByPlural();
    const recipe = await createRecipe(app, alice, { ingredientCategories: ingredients({ id: "a", name: unknownName, food: food.id }) });
    expect((await call(app, admin, `/admin/foods/${food.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await getRecipe(alice, recipe.id)).ingredientFoods).toEqual({});
    expect(rowsOf(recipe.id)).toEqual([]);
    const names = (await jsonOf(await call(app, alice, "/foods"))) as FoodNamesList;
    expect(names.foods.map((entry) => entry.id)).not.toContain(food.id);
    const deleted = (await jsonOf(await call(app, admin, "/admin/foods?filter=deleted"))) as AdminFoodPage;
    expect(deleted.items.map((item) => [item.id, item.deleted])).toEqual([[food.id, true]]);
    const restored = (await jsonOf(await call(app, admin, `/admin/foods/${food.id}/restore`, { method: "POST" }))) as AdminFood;
    expect([restored.status, restored.deleted]).toEqual(["builtIn", false]);
    expect((await getRecipe(alice, recipe.id)).ingredientFoods.a).toEqual(expect.objectContaining({ id: food.id, chosen: true }));

    const own = (await jsonOf(await call(app, admin, "/admin/foods", { body: { names: { en: { name: unknownName } } } }))) as AdminFood;
    expect((await call(app, admin, `/admin/foods/${own.food.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, admin, `/admin/foods/${own.food.id}`)).status).toBe(404);
  });

  it("refuse to reset an own food", async () => {
    const own = (await jsonOf(await call(app, admin, "/admin/foods", { body: { names: { en: { name: unknownName } } } }))) as AdminFood;
    expect((await call(app, admin, `/admin/foods/${own.food.id}/reset`, { method: "POST" })).status).toBe(400);
  });

  it("get a spelling from Not matched yet, and the recipe links", async () => {
    const food = builtInFoods().foods[0];
    const recipe = await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ id: "a", name: unknownName }) });
    const response = await call(app, admin, `/admin/foods/${food.id}/spellings`, { body: { language: "en", spelling: unknownName } });
    expect(response.status).toBe(200);
    expect(((await jsonOf(response)) as AdminFood).food.names.en!.spellings).toContain(unknownName);
    expect((await getRecipe(alice, recipe.id)).ingredientFoods.a?.id).toBe(food.id);
    const unmatched = (await jsonOf(await call(app, admin, "/admin/foods/unmatched"))) as UnmatchedFoodNames;
    expect(unmatched.items.map((item) => item.name)).not.toContain(unknownName);
  });

  it("keep the name they are shown by when they get a spelling in a language they have no name in", async () => {
    const { food } = await createOwn({ en: { name: unknownName } });
    const response = await call(app, admin, `/admin/foods/${food!.id}/spellings`, { body: { language: "de", spelling: "Zzyzxpaste" } });
    expect(((await jsonOf(response)) as AdminFood).food.names).toEqual({
      en: { name: unknownName, plural: unknownName, spellings: [] },
      de: { name: unknownName, plural: unknownName, spellings: ["Zzyzxpaste"] },
    });
  });

  it("refuse the name another food is shown by in a language that one is not translated into", async () => {
    await createOwn({ en: { name: unknownName } });
    const { response } = await createOwn({ de: { name: unknownName } });
    expect(response.status).toBe(409);
  });

  it("can lose a language again, but not their last name", async () => {
    const { food } = await createOwn({ en: { name: unknownName }, de: { name: "Zzyzxpaste" } });
    const change = (names: object) => call(app, admin, `/admin/foods/${food!.id}`, { method: "PUT", body: { names } });
    expect(((await jsonOf(await change({ de: { name: "Zzyzxpaste" } }))) as AdminFood).food.names).toEqual({ de: { name: "Zzyzxpaste", plural: "Zzyzxpaste", spellings: [] } });
    expect((await change({ de: { name: "" } })).status).toBe(400);
    expect((await change({ de: { spellings: ["Paste"] } })).status).toBe(400);
  });

  it("refuse to restore or reset a food whose name another food took meanwhile", async () => {
    const food = builtInFoods().foods[0];
    expect((await call(app, admin, `/admin/foods/${food.id}`, { method: "DELETE" })).status).toBe(204);
    const { food: taker } = await createOwn({ en: { name: food.names.en!.name } });
    for (const action of ["restore", "reset"]) {
      const response = await call(app, admin, `/admin/foods/${food.id}/${action}`, { method: "POST" });
      expect(response.status).toBe(409);
      expect((await jsonOf(response)).error).toBe("food_name_taken");
    }
    expect(((await jsonOf(await call(app, admin, `/admin/foods/${food.id}`))) as AdminFood).deleted).toBe(true);
    expect((await call(app, admin, `/admin/foods/${taker!.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, admin, `/admin/foods/${food.id}/restore`, { method: "POST" })).status).toBe(200);
  });

  it("keep the parent of a food when that parent is deleted, so the food can still be changed and comes back whole", async () => {
    const builtInParent = builtInFoods().foods.find((food) => builtInFoods().foods.some((other) => other.parent === food.id))!;
    const builtInChild = builtInFoods().foods.find((food) => food.parent === builtInParent.id)!;
    const { food: own } = await createOwn({ en: { name: unknownName } });
    expect((await call(app, admin, `/admin/foods/${builtInParent.id}`, { method: "DELETE" })).status).toBe(204);

    expect((await putFood(builtInChild, { keepsDays: 77 })).status).toBe(200);
    const shown = (await jsonOf(await call(app, admin, `/admin/foods/${builtInChild.id}`))) as AdminFood;
    expect(shown.parent).toEqual(expect.objectContaining({ id: builtInParent.id, deleted: true, names: { en: { name: builtInParent.names.en!.name }, de: { name: builtInParent.names.de!.name } } }));
    expect((await call(app, admin, `/admin/foods/${builtInChild.id}/spellings`, { body: { language: "en", spelling: "Zzyzx spelling" } })).status).toBe(200);
    expect((await putFood(own!, { parent: builtInParent.id })).status).toBe(400);
    expect((await call(app, admin, `/admin/foods/${builtInParent.id}/restore`, { method: "POST" })).status).toBe(200);
    expect(((await jsonOf(await call(app, admin, `/admin/foods/${builtInChild.id}`))) as AdminFood).food.parent).toBe(builtInParent.id);
  });

  it("take an own food away as the parent of the foods below it when it is deleted, since it cannot come back", async () => {
    const { food: parent } = await createOwn({ en: { name: "Zzyzx root" } });
    const { food: child } = await createOwn({ en: { name: unknownName } }, parent!.id);
    expect((await call(app, admin, `/admin/foods/${parent!.id}`, { method: "DELETE" })).status).toBe(204);
    const shown = (await jsonOf(await call(app, admin, `/admin/foods/${child!.id}`))) as AdminFood;
    expect([shown.food.parent, shown.parent, shown.status]).toEqual([null, null, "own"]);
    expect((await putFood(shown.food, { keepsDays: 5 })).status).toBe(200);
  });

  it("keep what the foods below a deleted own food contain, and let a built-in one still follow the built-in list", async () => {
    const { food: parent } = await createOwn({ en: { name: "Zzyzx root" } });
    await putFood(parent!, { contains: ["milk"] });
    const { food: child } = await createOwn({ en: { name: unknownName } }, parent!.id);
    const builtInChild = builtInFoods().foods.find((food) => food.parent === null && food.contains?.length && !builtInFoods().foods.some((other) => other.parent === food.id))!;
    expect((await putFood(builtInChild, { parent: parent!.id })).status).toBe(200);
    expect((await call(app, admin, `/admin/foods/${parent!.id}`, { method: "DELETE" })).status).toBe(204);
    const stored = (id: string) => test.ctx.db.select().from(foodRows).where(eq(foodRows.id, id)).get()!.data!;
    expect(stored(child!.id)).toMatchObject({ parent: null, contains: ["milk"] });
    expect(stored(builtInChild.id)).toMatchObject({ parent: null, contains: null });
  });

  it("refuse a parent that makes a food or the foods below it more than two levels deep, or a cycle", async () => {
    const { food: top } = await createOwn({ en: { name: "Zzyzx top" } });
    const { food: middle } = await createOwn({ en: { name: "Zzyzx middle" } }, top!.id);
    const { food: bottom, response } = await createOwn({ en: { name: "Zzyzx bottom" } }, middle!.id);
    expect(response.status).toBe(201);
    expect((await createOwn({ en: { name: "Zzyzx deeper" } }, bottom!.id)).response.status).toBe(400);
    expect((await putFood(top!, { parent: bottom!.id })).status).toBe(400);
    expect((await putFood(top!, { parent: top!.id })).status).toBe(400);
    const { food: other } = await createOwn({ en: { name: "Zzyzx other" } });
    expect((await putFood(top!, { parent: other!.id })).status).toBe(400);
    expect((await putFood(bottom!, { parent: top!.id })).status).toBe(200);
  });

  it("match the recipes again a moment after a change, once for a burst, and reads never see the old matches", async () => {
    const timing = { ...recipeFoodsRefreshTiming };
    Object.assign(recipeFoodsRefreshTiming, { quietMs: 100, maxWaitMs: 1000 });
    try {
      const recipe = await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ id: "a", name: unknownName }) });
      const before = matchedVersion();
      const { food } = await createOwn({ en: { name: unknownName } });
      for (const spelling of ["Zzyzx one", "Zzyzx two"]) {
        expect((await call(app, admin, `/admin/foods/${food!.id}/spellings`, { body: { language: "en", spelling } })).status).toBe(200);
      }
      expect(matchedVersion()).toBe(before);
      expect((await getRecipe(alice, recipe.id)).ingredientFoods.a?.id).toBe(food!.id);
      expect(await usesOf(food!.id)).toBe(1);
      expect(matchedVersion()).toBe(matchedValueOf(getCatalog(test.ctx)));

      const { food: second } = await createOwn({ en: { name: "Zzyzx later" } });
      expect(second).toBeDefined();
      expect(matchedVersion()).not.toBe(matchedValueOf(getCatalog(test.ctx)));
      await waitFor(() => matchedVersion() === matchedValueOf(getCatalog(test.ctx)), recipeFoodsRefreshTiming.quietMs * 10);
    } finally {
      Object.assign(recipeFoodsRefreshTiming, timing);
    }
  });

  it("log a match that fails instead of ending the server", async () => {
    await createOwn({ en: { name: unknownName } });
    const timing = { ...recipeFoodsRefreshTiming };
    Object.assign(recipeFoodsRefreshTiming, { quietMs: 1, maxWaitMs: 1 });
    test.ctx.db.$client.run("PRAGMA query_only = ON");
    try {
      foodListChanged(test.ctx);
      await waitFor(() => test.logs.some((entry) => entry.message === "Matching recipes to the changed foods failed"));
    } finally {
      test.ctx.db.$client.run("PRAGMA query_only = OFF");
      Object.assign(recipeFoodsRefreshTiming, timing);
    }
  });

  it("search the USDA list", async () => {
    const entry = (await import("../lib/foods/builtInFoods")).usdaFoods().foods[0];
    const word = entry.name.split(/[\s,]+/)[0];
    const results = (await jsonOf(await call(app, admin, `/admin/foods/usda?q=${encodeURIComponent(word.slice(0, 4).toLowerCase())}`))) as UsdaFood[];
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(25);
    expect(results[0]).toEqual({ id: expect.any(Number), name: expect.stringContaining(word.slice(0, 4)), nutrition: expect.objectContaining({ kcal: expect.anything() }) });
    expect((await call(app, admin, "/admin/foods/usda?q=")).status).toBe(400);
  });
});

describe("names that match no food", () => {
  const unmatched = async () => (await jsonOf(await call(app, admin, "/admin/foods/unmatched"))) as UnmatchedFoodNames;

  it("lists names of public recipes with their count, never recipe titles", async () => {
    await createRecipe(app, alice, { title: "Secret stew", visibility: "public", ingredientCategories: ingredients({ name: unknownName }) });
    await createRecipe(app, alice, { title: "Other stew", visibility: "public", ingredientCategories: ingredients({ name: `${unknownName}, mild` }) });
    const list = await unmatched();
    expect(list.items).toEqual([expect.objectContaining({ name: unknownName, recipes: 2, language: "en" })]);
    expect(JSON.stringify(list)).not.toContain("stew");
  });

  it("lists names of private recipes only once three people use them", async () => {
    const bob = await createTestUser(test.ctx);
    await createRecipe(app, alice, { ingredientCategories: ingredients({ name: unknownName }) });
    await createRecipe(app, bob, { visibility: "household", ingredientCategories: ingredients({ name: unknownName }) });
    expect((await unmatched()).items).toEqual([]);
    await createRecipe(app, admin, { ingredientCategories: ingredients({ name: unknownName }) });
    expect((await unmatched()).items.map((item) => [item.name, item.recipes])).toEqual([[unknownName, 3]]);
  });

  it("leaves out ingredients set to no food, matched ones and empty names", async () => {
    const food = linkedByPlural();
    await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ name: unknownName, food: "none" }, { name: food.names.en!.plural }, { name: " " }) });
    expect((await unmatched()).items).toEqual([]);
  });

  it("can be ignored and brought back", async () => {
    await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ name: unknownName }) });
    expect((await call(app, admin, "/admin/foods/ignored", { body: { name: unknownName } })).status).toBe(204);
    expect(await unmatched()).toEqual({ items: [], ignored: [unknownName] });
    const countOf = async () => ((await jsonOf(await call(app, admin, "/admin/foods/unmatched/count"))) as UnmatchedFoodNameCount).count;
    expect(await countOf()).toBe(0);
    expect((await call(app, admin, `/admin/foods/ignored?name=${encodeURIComponent(unknownName)}`, { method: "DELETE" })).status).toBe(204);
    expect((await unmatched()).items.map((item) => item.name)).toEqual([unknownName]);
    expect(await countOf()).toBe(1);
    expect("unmatched" in ((await jsonOf(await call(app, admin, "/admin/foods"))) as AdminFoodPage)).toBe(false);
  });

  it("never shows a spelling from one person's private recipes, also when the name is listed", async () => {
    const privateSpelling = `${unknownName} (from Mrs Kim, 5th street)`;
    for (let index = 0; index < 3; index++) await createRecipe(app, alice, { ingredientCategories: ingredients({ name: privateSpelling }) });
    await createRecipe(app, admin, { visibility: "public", ingredientCategories: ingredients({ name: `${unknownName}, mild` }) });
    const list = await unmatched();
    expect(list.items.map((item) => [item.name, item.recipes])).toEqual([[`${unknownName}, mild`, 4]]);
    expect(JSON.stringify(list)).not.toContain("Mrs Kim");

    const bob = await createTestUser(test.ctx);
    const carol = await createTestUser(test.ctx);
    const otherName = "Qwxv sauce";
    for (const [user, spelling] of [[alice, `${otherName} (Grandma's)`], [bob, `${otherName}, Bob's jar`], [carol, otherName.toUpperCase()]] as const) {
      await createRecipe(app, user, { ingredientCategories: ingredients({ name: spelling }) });
    }
    const names = (await unmatched()).items.map((item) => item.name);
    expect(names).toContain("qwxv sauce");
    expect(JSON.stringify(names)).not.toMatch(/Grandma|Bob|QWXV/);
  });

  it("suggests a food the name may be another spelling of", async () => {
    const food = linkedByPlural((candidate) => candidate.names.en!.name.length >= 4);
    const name = `${food.names.en!.name}zzyx`;
    await createRecipe(app, alice, { visibility: "public", ingredientCategories: ingredients({ name }) });
    const [item] = (await unmatched()).items;
    expect(item.name).toBe(name);
    expect(item.suggestion?.id).toBeDefined();
  });
});

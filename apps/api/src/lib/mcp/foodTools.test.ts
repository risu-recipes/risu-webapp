import type { Recipe } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();

const ingredients = (...items: Record<string, unknown>[]) => ({ ingredientCategories: [{ name: "", ingredients: items }] });

interface Unlinked {
  items: { recipeId: string; recipeTitle: string; ingredientId: string; name: string; amount: number; unit: string; candidates: { id: string }[] }[];
  total: number;
  page: number;
}

describe("search_foods", () => {
  it("finds foods with their names by language, aisle and parent", async () => {
    const { secret } = await mcp.setup();
    const { items } = await mcp.toolData<{ items: { id: string; names: { en: string; de: string }; aisle: string; parent: string | null }[] }>(secret, "search_foods", { q: "red onion" });
    expect(items[0]).toEqual({ id: "red-onion", names: { en: "Red onion", de: expect.any(String) }, aisle: "produce", parent: "onion" });
    const german = await mcp.toolData<{ items: { id: string }[] }>(secret, "search_foods", { q: "Zwiebel", language: "de" });
    expect(german.items.map((item) => item.id)).toContain("onion");
  });

  it("returns at most 20 foods", async () => {
    const { secret } = await mcp.setup();
    const { items } = await mcp.toolData<{ items: unknown[] }>(secret, "search_foods", { q: "a" });
    expect(items.length).toBe(20);
  });

  it("needs the recipes:read scope", async () => {
    const { alice } = await mcp.setup();
    const key = await mcp.createKey(alice, ["shopping_list:read"]);
    expect(await mcp.toolError(key, "search_foods", { q: "onion" })).toContain("recipes:read");
  });
});

describe("list_unlinked_ingredients", () => {
  it("lists the unlinked ingredients of your own recipes only, with candidates", async () => {
    const { secret, admin } = await mcp.setup();
    const mine = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Onions", amount: 2 }, { id: "b", name: "Zzyzx onion relish", amount: 1, unit: "tbsp" }, { id: "c", name: "Love", food: "none" }, { id: "d", name: "Zzyzx paste" }));
    const other = await mcp.createKey(admin);
    await mcp.createRecipe(other, { ...ingredients({ id: "x", name: "Zzyzx paste" }), visibility: "public" });
    const page = await mcp.toolData<Unlinked>(secret, "list_unlinked_ingredients");
    expect(page.total).toBe(2);
    expect(page.items.map((item) => [item.recipeId, item.ingredientId])).toEqual([[mine.id, "b"], [mine.id, "d"]]);
    expect(page.items[0]).toMatchObject({ recipeTitle: "Bread", name: "Zzyzx onion relish", amount: 1, unit: "tbsp" });
    expect(page.items[0].candidates.length).toBeLessThanOrEqual(3);
    expect(page.items[0].candidates.map((food) => food.id)).toContain("onion");
  });

  it("pages and narrows to one recipe", async () => {
    const { secret } = await mcp.setup();
    const first = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Zzyzx one" }, { id: "b", name: "Zzyzx two" }));
    const second = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Zzyzx three" }));
    const page = await mcp.toolData<Unlinked>(secret, "list_unlinked_ingredients", { page: 2, pageSize: 2 });
    expect(page).toMatchObject({ total: 3, page: 2 });
    expect(page.items.map((item) => item.name)).toEqual(["Zzyzx three"]);
    const one = await mcp.toolData<Unlinked>(secret, "list_unlinked_ingredients", { recipeId: first.id });
    expect(one.items.map((item) => item.recipeId)).toEqual([first.id, first.id]);
    expect(second.id).not.toBe(first.id);
  });

  it("refuses someone else's recipe", async () => {
    const { secret, admin } = await mcp.setup();
    const other = await mcp.createKey(admin);
    const hidden = await mcp.createRecipe(other);
    const shown = await mcp.createRecipe(other, { visibility: "public" });
    expect(await mcp.toolError(secret, "list_unlinked_ingredients", { recipeId: hidden.id })).toBe("Recipe not found");
    expect(await mcp.toolError(secret, "list_unlinked_ingredients", { recipeId: shown.id })).toContain("own recipes");
  });
});

describe("link_ingredient_foods", () => {
  it("links, unlinks and sets no food, changing only the ingredients sent", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Zzyzx paste" }, { id: "b", name: "Onions" }, { id: "c", name: "Garlic", food: "salt" }));
    const linked = await mcp.toolData<{ links: Record<string, { id: string; chosen: boolean } | null>; updatedAt: string }>(secret, "link_ingredient_foods", {
      recipeId: recipe.id,
      links: [{ ingredientId: "a", food: "garlic" }, { ingredientId: "c", food: "auto" }],
    });
    expect(linked.links).toEqual({ a: expect.objectContaining({ id: "garlic", chosen: true }), c: expect.objectContaining({ id: "garlic", chosen: false }) });
    const read = await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id });
    expect(read.ingredientCategories[0].ingredients.map((item) => item.food)).toEqual(["garlic", undefined, undefined]);
    expect(read.ingredientFoods.b).toMatchObject({ id: "onion", chosen: false });
    const none = await mcp.toolData<{ links: Record<string, unknown> }>(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "b", food: "none" }], baseUpdatedAt: linked.updatedAt });
    expect(none.links).toEqual({ b: null });
    expect((await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id })).ingredientCategories[0].ingredients[1].food).toBe("none");
  });

  it("keeps a food the name matches anyway automatic", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Onions", amount: 2 }));
    const { links } = await mcp.toolData<{ links: Record<string, { id: string; chosen: boolean }> }>(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "a", food: "onion" }] });
    expect(links.a).toMatchObject({ id: "onion", chosen: false });
    expect((await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id })).ingredientCategories[0].ingredients[0].food).toBeUndefined();
  });

  it("refuses unknown ingredients and foods, other people's recipes and stale versions", async () => {
    const { secret, admin } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Zzyzx paste" }));
    expect(await mcp.toolError(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "nope", food: "garlic" }] })).toContain("no ingredient nope");
    expect(await mcp.toolError(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "a", food: "zzyzx" }] })).toContain("no food zzyzx");
    expect(await mcp.toolError(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "a", food: "garlic" }, { ingredientId: "a", food: "salt" }] })).toContain("only once");
    const shown = await mcp.createRecipe(await mcp.createKey(admin), { visibility: "public" });
    expect(await mcp.toolError(secret, "link_ingredient_foods", { recipeId: shown.id, links: [{ ingredientId: "flour", food: "garlic" }] })).toBe("Only the owner can change this recipe");
    await mcp.toolData(secret, "update_recipe", { id: recipe.id, changes: { title: "Newer" } });
    expect(await mcp.toolError(secret, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "a", food: "garlic" }], baseUpdatedAt: recipe.updatedAt })).toContain("changed since");
  });

  it("needs the recipes:write scope", async () => {
    const { alice, secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, ingredients({ id: "a", name: "Zzyzx paste" }));
    const readOnly = await mcp.createKey(alice, ["recipes:read"]);
    expect(await mcp.toolError(readOnly, "link_ingredient_foods", { recipeId: recipe.id, links: [{ ingredientId: "a", food: "garlic" }] })).toContain("recipes:write");
  });
});

describe("the admin's food tools", () => {
  it("lists names no food matches, without private ones of fewer than 3 people", async () => {
    const { secret, alice } = await mcp.setupAdmin();
    const aliceKey = await mcp.createKey(alice);
    await mcp.createRecipe(aliceKey, { ...ingredients({ id: "a", name: "Zzyzx paste" }), visibility: "public" });
    await mcp.createRecipe(aliceKey, ingredients({ id: "a", name: "Secret sauce of mine" }));
    const { items, total } = await mcp.toolData<{ items: { name: string; recipes: number }[]; total: number }>(secret, "list_unmatched_food_names");
    expect(items.map((item) => item.name)).toEqual(["Zzyzx paste"]);
    expect(total).toBe(1);
    await mcp.createRecipe(aliceKey, { ...ingredients({ id: "a", name: "Zzyzx paste" }, { id: "b", name: "Qwxyz blorp" }), visibility: "public" });
    const limited = await mcp.toolData<{ items: { name: string; suggestion: unknown }[]; total: number }>(secret, "list_unmatched_food_names", { limit: 1 });
    expect(limited.items.map((item) => item.name)).toEqual(["Zzyzx paste"]);
    expect(limited.total).toBe(2);
  });

  it("adds a spelling, after which recipes link by it", async () => {
    const { secret, admin, alice } = await mcp.setupAdmin();
    const aliceKey = await mcp.createKey(alice);
    const recipe = await mcp.createRecipe(aliceKey, ingredients({ id: "a", name: "Zzyzx paste" }));
    mcp.test.logs.length = 0;
    const food = await mcp.toolData<{ food: { names: { en: { spellings: string[] } } } }>(secret, "add_food_spelling", { id: "garlic", language: "en", spelling: "Zzyzx paste" });
    expect(food.food.names.en.spellings).toContain("Zzyzx paste");
    expect((await mcp.toolData<Recipe>(aliceKey, "get_recipe", { id: recipe.id })).ingredientFoods.a).toMatchObject({ id: "garlic", chosen: false });
    expect(mcp.test.logs.filter((entry) => entry.area === "admin")).toEqual([expect.objectContaining({ fields: { tool: "add_food_spelling", actorId: admin.id, targetId: "garlic" } })]);
  });

  it("creates a food that ingredients link to", async () => {
    const { secret } = await mcp.setupAdmin();
    const created = await mcp.toolData<{ food: { id: string; names: object; aisle: string } }>(secret, "create_food", { names: { en: { name: "Zzyzx paste" } }, aisle: "pantry", parent: "garlic" });
    expect(created.food).toMatchObject({ aisle: "pantry", parent: "garlic" });
    expect(created.food.names).toEqual({ en: { name: "Zzyzx paste", plural: "Zzyzx paste", spellings: [] } });
    const recipe = await mcp.createRecipe(secret, ingredients({ id: "a", name: "2 tbsp zzyzx paste" }));
    expect(recipe.ingredientFoods.a).toMatchObject({ id: created.food.id });
    const { items } = await mcp.toolData<{ items: { id: string }[] }>(secret, "search_foods", { q: "zzyzx" });
    expect(items.map((item) => item.id)).toEqual([created.food.id]);
  });

  it("creates a food with what it contains, none of it, or not checked yet", async () => {
    const { secret } = await mcp.setupAdmin();
    const containsOf = async (name: string, contains?: string[]) => (await mcp.toolData<{ food: { contains: string[] | null } }>(secret, "create_food", { names: { en: { name } }, aisle: "pantry", contains })).food.contains;
    expect(await containsOf("Zzyzx cream", ["milk", "gluten"])).toEqual(["gluten", "milk"]);
    expect(await containsOf("Zzyzx water", [])).toEqual([]);
    expect(await containsOf("Zzyzx paste")).toBeNull();
    expect(await mcp.toolError(secret, "create_food", { names: { en: { name: "Zzyzx" } }, aisle: "pantry", contains: ["zzyzx"] })).toContain("contains");
  });

  it("refuses a food without a name, and writes without admin:write", async () => {
    const { secret, admin } = await mcp.setupAdmin();
    expect(await mcp.toolError(secret, "create_food", { names: {}, aisle: "pantry" })).toContain("A food needs a name");
    const readOnly = await mcp.createKey(admin, ["admin:read"]);
    expect(await mcp.toolError(readOnly, "add_food_spelling", { id: "garlic", language: "en", spelling: "Zzyzx" })).toContain("admin:write");
  });
});

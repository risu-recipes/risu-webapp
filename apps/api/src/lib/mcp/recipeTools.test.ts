import type { SimilarRecipes } from "@risu/shared/cook";
import type { CookedEvent, Recipe } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { useMcpTestApp } from "../../test/mcpHelpers";
import { builtInFoods } from "../foods/builtInFoods";

const mcp = useMcpTestApp();

/** alice with a full key, and the admin as another user with a key of their own */
async function twoUsers() {
  const { admin, alice, secret } = await mcp.setup();
  return { admin, alice, secret, other: await mcp.createKey(admin) };
}

describe("delete_recipe", () => {
  it("deletes your own recipe", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    expect(await mcp.toolData(secret, "delete_recipe", { id: recipe.id })).toEqual({ id: recipe.id, deleted: true });
    expect(await mcp.toolError(secret, "get_recipe", { id: recipe.id })).toBe("Recipe not found");
  });

  it("refuses someone else's recipe", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await mcp.createRecipe(other);
    const shown = await mcp.createRecipe(other, { visibility: "public" });
    expect(await mcp.toolError(secret, "delete_recipe", { id: hidden.id })).toBe("Recipe not found");
    expect(await mcp.toolError(secret, "delete_recipe", { id: shown.id })).toBe("Only the owner can change this recipe");
  });

  it("needs the recipes:write scope", async () => {
    const { alice, secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const readOnly = await mcp.createKey(alice, ["recipes:read"]);
    expect(await mcp.toolError(readOnly, "delete_recipe", { id: recipe.id })).toContain("recipes:write");
  });
});

describe("update_recipe", () => {
  it("keeps step ids, and so step pictures, when the steps are rewritten without ids", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, { stepCategories: [{ name: "", steps: [{ id: "s1", text: "One" }, { id: "s2", text: "Two" }] }] });
    const { recipe: updated } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { stepCategories: [{ steps: [{ text: "One, shorter" }, { text: "Two, shorter" }, { text: "Three" }] }] } });
    const ids = updated.stepCategories[0].steps.map((step) => step.id);
    expect(ids.slice(0, 2)).toEqual(["s1", "s2"]);
    expect(ids[2]).toMatch(/^[\w-]{1,64}$/);
  });

  it("sets, keeps and turns off a step's timer", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, { stepCategories: [{ name: "", steps: [{ id: "s1", text: "Simmer", timer: { seconds: 600, maxSeconds: 900 } }] }] });
    expect(recipe.stepCategories[0].steps[0].timer).toEqual({ seconds: 600, maxSeconds: 900 });
    const { recipe: renamed } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { title: "Curry" } });
    expect(renamed.stepCategories[0].steps[0].timer).toEqual({ seconds: 600, maxSeconds: 900 });
    const { recipe: off } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { stepCategories: [{ steps: [{ text: "Simmer", timer: "off" }] }] } });
    expect(off.stepCategories[0].steps[0]).toMatchObject({ id: "s1", timer: "off" });
    expect(await mcp.toolError(secret, "update_recipe", { id: recipe.id, changes: { stepCategories: [{ steps: [{ text: "Simmer", timer: { seconds: 0 } }] }] } })).toBeTruthy();
  });

  it("refuses to overwrite a newer version when given the version it read", async () => {
    const { secret } = await mcp.setup();
    const read = await mcp.createRecipe(secret, { title: "Bread", description: "Crusty" });
    const updated = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: read.id, changes: { title: "Sourdough" }, baseUpdatedAt: read.updatedAt });
    expect(updated.recipe).toMatchObject({ title: "Sourdough", description: "Crusty" });
    expect(await mcp.toolError(secret, "update_recipe", { id: read.id, changes: { title: "Rye" }, baseUpdatedAt: read.updatedAt })).toContain("changed since you opened it");
    expect((await mcp.toolData<Recipe>(secret, "get_recipe", { id: read.id })).title).toBe("Sourdough");
  });

  it("changes only the fields sent and keeps the rest", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, { description: "Crusty", note: "Use rye", prepTime: 600, sources: [{ name: "Grandma", url: "" }] });
    const { recipe: updated } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { title: "Sourdough", cookingTime: 2400 } });
    expect(updated).toMatchObject({ title: "Sourdough", cookingTime: 2400, description: "Crusty", note: "Use rye", prepTime: 600, sources: [{ name: "Grandma", url: "" }] });
    expect(updated.amountsTo).toEqual({ amount: 4, unit: "servings" });
    expect(updated.ingredientCategories).toEqual(recipe.ingredientCategories);
    expect(updated.stepCategories).toEqual(recipe.stepCategories);
  });

  it("finds recipes like others, and nothing about ones the caller cannot read", async () => {
    const { secret, admin } = await mcp.setup();
    const ingredients = (...names: string[]) => ({ ingredientCategories: [{ name: "", ingredients: names.map((name) => ({ name, amount: 200, unit: "g" })) }] });
    const pie = await mcp.createRecipe(secret, { title: "Pie", ...ingredients("Spinach", "Feta", "Filo pastry") });
    await mcp.createRecipe(secret, { title: "Omelette", ...ingredients("Eggs", "Spinach", "Feta") });
    const other = await mcp.createKey(admin);
    await mcp.createRecipe(other, { title: "Spinach bake", visibility: "public", ...ingredients("Spinach", "Feta") });
    const hidden = await mcp.createRecipe(other, { title: "Hidden pie", ...ingredients("Spinach", "Feta", "Filo pastry") });
    const find = (args: Record<string, unknown>) => mcp.toolData<SimilarRecipes>(secret, "find_similar_recipes", args);
    const { picked, matches } = await find({ recipeIds: [pie.id, hidden.id] });
    expect(picked.map((recipe) => recipe.title)).toEqual(["Pie"]);
    expect(matches.map((match) => match.recipe.title)).toEqual(["Spinach bake", "Omelette"]);
    expect([...matches[0].shares].sort()).toEqual(["feta", "spinach"]);
    expect((await find({ recipeIds: [pie.id], scope: "mine" })).matches.map((match) => match.recipe.title)).toEqual(["Omelette"]);
    expect((await find({ recipeIds: [pie.id], limit: 1 })).matches).toHaveLength(1);
    expect(await mcp.toolError(await mcp.createKey(admin, ["shopping_list:read"]), "find_similar_recipes", { recipeIds: [pie.id] })).toContain("recipes:read");
  });

  it("carries the ingredients' foods", async () => {
    const { secret } = await mcp.setup();
    const [food] = builtInFoods().foods;
    const recipe = await mcp.createRecipe(secret, { ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "Zzyzx paste", food: food.id }, { id: "b", name: "Salt", food: "none" }] }] });
    const read = await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id });
    expect(read.ingredientCategories[0].ingredients.map((item) => item.food)).toEqual([food.id, "none"]);
    expect(read.ingredientFoods).toEqual({ a: expect.objectContaining({ id: food.id, chosen: true }) });
  });

  it("carries the nutrition estimate", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret, { amountsTo: { amount: 12, unit: "cookies" }, ingredientCategories: [{ name: "", ingredients: [{ name: "Flour", amount: 300, unit: "g" }, { name: "Sugar", amount: 100, unit: "g" }] }] });
    const read = await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id });
    // 300 g flour and 100 g sugar: 1479 kcal for twelve cookies
    expect(read.nutrition).toMatchObject({ per: "unit", values: { kcal: 120 }, counted: 2, total: 2 });
  });

  it("replaces a list that is sent as a whole", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const ingredients = [{ name: "", ingredients: [{ id: "flour", name: "Flour", amount: 400, unit: "g" }, { id: "salt", name: "Salt", amount: 10, unit: "g" }] }];
    const { recipe: updated } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { ingredientCategories: ingredients } });
    expect(updated.ingredientCategories[0].ingredients.map((item) => [item.id, item.amount])).toEqual([["flour", 400], ["salt", 10]]);
    expect(updated.stepCategories).toEqual(recipe.stepCategories);
    const { recipe: cleared } = await mcp.toolData<{ recipe: Recipe }>(secret, "update_recipe", { id: recipe.id, changes: { rating: 4, sources: [] } });
    expect(cleared).toMatchObject({ rating: 4, sources: [], title: "Bread" });
  });

  it("wants at least one change and checks the result like a full recipe", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    expect(await mcp.toolError(secret, "update_recipe", { id: recipe.id, changes: {} })).toContain("Send at least one field to change");
    const duplicate = [{ name: "", steps: [{ id: "bake", text: "a" }, { id: "bake", text: "b" }] }];
    expect(await mcp.toolError(secret, "update_recipe", { id: recipe.id, changes: { stepCategories: duplicate } })).toContain("Step ids must be unique");
    expect((await mcp.toolData<Recipe>(secret, "get_recipe", { id: recipe.id })).stepCategories).toEqual(recipe.stepCategories);
  });

  it("refuses someone else's recipe", async () => {
    const { secret, other } = await twoUsers();
    const shown = await mcp.createRecipe(other, { visibility: "public" });
    expect(await mcp.toolError(secret, "update_recipe", { id: shown.id, changes: { title: "Mine now" } })).toBe("Only the owner can change this recipe");
  });
});

describe("cooked history", () => {
  it("lists and deletes your entries", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const event = await mcp.toolData<CookedEvent>(secret, "mark_cooked", { id: recipe.id, cookedAt: "2026-12-01T18:00:00+01:00" });
    const { items } = await mcp.toolData<{ items: CookedEvent[] }>(secret, "list_cooked", { id: recipe.id });
    expect(items.map((item) => [item.id, item.own])).toEqual([[event.id, true]]);

    expect(await mcp.toolData(secret, "delete_cooked_entry", { id: recipe.id, eventId: event.id })).toEqual({ id: event.id, deleted: true });
    expect((await mcp.toolData(secret, "list_cooked", { id: recipe.id })).items).toEqual([]);
  });

  it("lists a time range of the cooking history", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    await mcp.toolData(secret, "mark_cooked", { id: recipe.id, cookedAt: "2026-12-01T18:00:00+01:00" });
    const range = { from: "2026-12-01T00:00:00+01:00", to: "2027-01-01T00:00:00+01:00" };
    const history = await mcp.toolData<{ items: { recipe: { id: string } }[]; totals: unknown }>(secret, "list_cooking_history", range);
    expect(history.items.map((item) => item.recipe.id)).toEqual([recipe.id]);
    expect(history.totals).toEqual({ meals: 1, recipes: 1 });
    expect((await mcp.toolData<{ items: unknown[] }>(secret, "list_cooking_history", { from: "2026-11-01T00:00:00+01:00", to: "2026-12-01T00:00:00+01:00" })).items).toEqual([]);
    expect(await mcp.toolError(secret, "list_cooking_history", { from: range.to, to: range.from })).toContain("from must be before to");
  });

  it("refuses the history of a recipe you cannot read and entries of others", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await mcp.createRecipe(other);
    expect(await mcp.toolError(secret, "list_cooked", { id: hidden.id })).toBe("Recipe not found");

    const shown = await mcp.createRecipe(other, { visibility: "public" });
    const event = await mcp.toolData<CookedEvent>(other, "mark_cooked", { id: shown.id });
    expect(await mcp.toolError(secret, "delete_cooked_entry", { id: shown.id, eventId: event.id })).toBe("Entry not found");
  });

  it("needs recipes:write to delete an entry", async () => {
    const { alice, secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const event = await mcp.toolData<CookedEvent>(secret, "mark_cooked", { id: recipe.id });
    const readOnly = await mcp.createKey(alice, ["recipes:read"]);
    expect((await mcp.toolData(readOnly, "list_cooked", { id: recipe.id })).items).toHaveLength(1);
    expect(await mcp.toolError(readOnly, "delete_cooked_entry", { id: recipe.id, eventId: event.id })).toContain("recipes:write");
  });
});

describe("set_recipe_labels", () => {
  it("replaces your labels on your recipe", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const labels = (await mcp.toolData<{ items: { id: string }[] }>(secret, "list_labels")).items;
    const first = await mcp.toolData<Recipe>(secret, "set_recipe_labels", { id: recipe.id, labelIds: [labels[0]!.id, labels[1]!.id] });
    expect(first.labelIds.sort()).toEqual([labels[0]!.id, labels[1]!.id].sort());

    const second = await mcp.toolData<Recipe>(secret, "set_recipe_labels", { id: recipe.id, labelIds: [] });
    expect(second.labelIds).toEqual([]);
  });

  it("labels a public recipe only once you saved it, and refuses unknown labels", async () => {
    const { secret, other } = await twoUsers();
    const shown = await mcp.createRecipe(other, { visibility: "public" });
    const own = await mcp.createRecipe(secret);
    const label = (await mcp.toolData<{ items: { id: string }[] }>(secret, "list_labels")).items[0]!.id;
    expect(await mcp.toolError(secret, "set_recipe_labels", { id: shown.id, labelIds: [label] })).toBe("You can only label your own, your saved and your household's recipes");

    await mcp.toolData(secret, "save_recipe", { id: shown.id });
    expect((await mcp.toolData<Recipe>(secret, "set_recipe_labels", { id: shown.id, labelIds: [label] })).labelIds).toEqual([label]);
    expect(await mcp.toolError(secret, "set_recipe_labels", { id: own.id, labelIds: ["nope"] })).toContain("label");
  });
});

describe("copy_recipe", () => {
  it("copies someone else's public recipe into a private one of yours", async () => {
    const { alice, secret, other } = await twoUsers();
    const original = await mcp.createRecipe(other, { title: "Soup", visibility: "public" });
    const { id, recipe } = await mcp.toolData<{ id: string; recipe: Recipe }>(secret, "copy_recipe", { id: original.id });
    expect(id).not.toBe(original.id);
    expect(recipe.title).toBe("Soup");
    expect(recipe.owner.id).toBe(alice.id);
    expect(recipe.basedOn?.recipeId).toBe(original.id);
    expect(recipe.visibility).toBe("private");
  });

  it("refuses a private recipe of someone else and a read-only key", async () => {
    const { alice, secret, other } = await twoUsers();
    const hidden = await mcp.createRecipe(other);
    expect(await mcp.toolError(secret, "copy_recipe", { id: hidden.id })).toBe("Recipe not found");
    const readOnly = await mcp.createKey(alice, ["recipes:read"]);
    expect(await mcp.toolError(readOnly, "copy_recipe", { id: hidden.id })).toContain("recipes:write");
  });
});

describe("list_recipe_collections", () => {
  it("lists your collections and whether they contain the recipe", async () => {
    const { secret } = await mcp.setup();
    const recipe = await mcp.createRecipe(secret);
    const withIt = await mcp.toolData<{ id: string }>(secret, "create_collection", { name: "Dinner" });
    const without = await mcp.toolData<{ id: string }>(secret, "create_collection", { name: "Baking" });
    await mcp.toolData(secret, "add_recipe_to_collection", { id: withIt.id, recipeId: recipe.id });

    const { items } = await mcp.toolData<{ items: { id: string; contains: boolean }[] }>(secret, "list_recipe_collections", { id: recipe.id });
    expect(Object.fromEntries(items.map((item) => [item.id, item.contains]))).toEqual({ [withIt.id]: true, [without.id]: false });
  });

  it("refuses a recipe you cannot read", async () => {
    const { secret, other } = await twoUsers();
    const hidden = await mcp.createRecipe(other);
    expect(await mcp.toolError(secret, "list_recipe_collections", { id: hidden.id })).toBe("Recipe not found");
  });
});

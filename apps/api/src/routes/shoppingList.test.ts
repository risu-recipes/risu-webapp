import type { LiveEvent } from "@risu/shared/live";
import type { ShoppingList, ShoppingRemoval } from "@risu/shared/shopping";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdMembers, households, recipes, shoppingListItems, shoppingListRecipes, shoppingLists, user } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { activeListFor } from "../lib/shopping/activeList";
import { addRecipes } from "../lib/shopping/shoppingList";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const base = "/api/v1/shopping-list";
const call = (user: TestUser | undefined, path: string, method = "GET", body?: unknown) => request(app, `${base}${path}`, { method, body, cookie: user?.cookie });
const getList = async (user: TestUser) => (await jsonOf(await call(user, ""))) as ShoppingList;

async function ok<T = ShoppingList>(user: TestUser, path: string, method: string, body?: unknown): Promise<T> {
  const response = await call(user, path, method, body);
  expect(response.status).toBeLessThan(300);
  return (await jsonOf(response)) as T;
}

const recipeBody = (overrides: Record<string, unknown> = {}) => ({
  title: "Bread",
  language: "en",
  amountsTo: { amount: 4, unit: "servings" },
  ingredientCategories: [
    {
      name: "",
      ingredients: [
        { id: "flour", name: "Flour", amount: 500, unit: "g" },
        { id: "salt", name: "Salt", amount: 0, unit: "" },
        { id: "egg", name: "Egg", amount: 1, unit: "", scales: false },
      ],
    },
  ],
  ...overrides,
});

async function createRecipe(user: TestUser, overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", { method: "POST", body: recipeBody(overrides), cookie: user.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const addRecipe = (user: TestUser, recipeId: string, amountMultiplier?: number) => ok(user, "/recipes", "POST", { recipeId, amountMultiplier });

function household(members: TestUser[]) {
  test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: members[0].id, timezone: "UTC" }).run();
  test.ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: "h", userId: member.id }))).run();
}

function leaveHousehold(user: TestUser) {
  test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, user.id)).run();
}

async function setup() {
  await createTestUser(test.ctx, { role: "admin" });
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

describe("access", () => {
  it("answers 401 to visitors on every route", async () => {
    const calls = [call(undefined, ""), call(undefined, "/recipes", "POST", { recipeId: "r" }), call(undefined, "/items", "POST", { name: "Milk" }), call(undefined, "/clear", "POST"), call(undefined, "/restore", "POST", { removed: { recipes: [], items: [] } })];
    for (const response of await Promise.all(calls)) {
      expect(response.status).toBe(401);
    }
  });

  it("answers 403 to banned users", async () => {
    await createTestUser(test.ctx, { role: "admin" });
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(banned, "")).status).toBe(403);
  });
});

describe("GET /shopping-list", () => {
  it("is empty for a new user and creates the list once", async () => {
    const { alice } = await setup();
    const list = await getList(alice);
    expect(list).toMatchObject({ version: 0, household: null, recipes: [], manual: [] });
    expect((await getList(alice)).id).toBe(list.id);
    expect(test.ctx.db.select().from(shoppingLists).all()).toHaveLength(1);
  });
});

describe("adding a recipe", () => {
  it("snapshots the ingredients at the multiplier, with no amount for 'to taste'", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const list = await addRecipe(alice, recipe.id, 2);
    expect(list.recipes).toHaveLength(1);
    const [group] = list.recipes;
    expect(group).toMatchObject({ recipeId: recipe.id, recipeTitle: "Bread", amountMultiplier: 2, amountsTo: { amount: 4, unit: "servings" } });
    expect(group.items.map((item) => [item.ingredientId, item.name, item.amount, item.unit, item.scales, item.checked])).toEqual([
      ["flour", "Flour", 500, "g", true, false],
      ["salt", "Salt", null, "", true, false],
      ["egg", "Egg", 1, "", false, false],
    ]);
    expect(list.manual).toEqual([]);
    expect(list.version).toBe(1);
  });

  it("leaves out ingredients without a name, so removing and undoing the recipe works", async () => {
    const { alice } = await setup();
    const ingredients = [{ id: "a", name: "Flour", amount: 1, unit: "" }, { id: "b", name: "", amount: 0, unit: "" }, { id: "c", name: "   ", amount: 0, unit: "" }];
    const list = await addRecipe(alice, (await createRecipe(alice, { ingredientCategories: [{ name: "", ingredients }] })).id);
    expect(list.recipes[0].items.map((item) => item.name)).toEqual(["Flour"]);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(list.recipes);
  });

  it("adds only the ingredients asked for (what is missing at home), as a partial group", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const list = await ok(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["egg", "flour"] });
    expect(list.recipes[0].items.map((item) => item.ingredientId)).toEqual(["flour", "egg"]);
    expect(test.ctx.db.select({ partial: shoppingListRecipes.partial }).from(shoppingListRecipes).get()?.partial).toBe(true);
    expect((await call(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: [] })).status).toBe(400);
  });

  it("refuses ingredient ids the recipe does not have, and changes nothing", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const before = await addRecipe(alice, recipe.id, 2);
    await ok(alice, "/items/check", "POST", { ids: [before.recipes[0].items[0].id], checked: true });
    const checked = await getList(alice);
    expect((await call(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["nope"] })).status).toBe(400);
    expect((await call(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["egg", "nope"] })).status).toBe(400);
    expect(await getList(alice)).toEqual(checked);
  });

  it("adds missing lines to the group the recipe already has, keeping its ticks, servings and plan entries", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const first = await ok(alice, "/recipes", "POST", { recipeId: recipe.id, amountMultiplier: 2, ingredientIds: ["flour"] });
    const group = first.recipes[0];
    await ok(alice, "/items/check", "POST", { ids: [group.items[0].id], checked: true });
    test.ctx.db.update(shoppingListRecipes).set({ planEntryIds: ["e1"] }).where(eq(shoppingListRecipes.id, group.id)).run();
    const second = await ok(alice, "/recipes", "POST", { recipeId: recipe.id, amountMultiplier: 3, ingredientIds: ["flour", "egg"] });
    expect(second.recipes).toHaveLength(1);
    expect(second.recipes[0]).toMatchObject({ id: group.id, amountMultiplier: 2 });
    expect(second.recipes[0].items.map((item) => [item.ingredientId, item.checked])).toEqual([["flour", true], ["egg", false]]);
    const row = test.ctx.db.select().from(shoppingListRecipes).where(eq(shoppingListRecipes.id, group.id)).get()!;
    expect(row.planEntryIds).toEqual(["e1"]);
    // Salt is still missing from the group
    expect(row.partial).toBe(true);
    await ok(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["salt"] });
    expect(test.ctx.db.select().from(shoppingListRecipes).where(eq(shoppingListRecipes.id, group.id)).get()?.partial).toBe(false);
  });

  it("adds the rest of a partial group when the recipe is added in full or merged from the meal plan", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    await ok(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["egg"] });
    const row = test.ctx.db.select().from(recipes).where(eq(recipes.id, recipe.id)).get()!;
    const merged = addRecipes(test.ctx, alice.id, [{ recipe: row, amountMultiplier: 1, planEntryIds: ["e2"] }], { merge: true });
    expect(merged.recipes).toHaveLength(1);
    expect(merged.recipes[0].items.map((item) => item.ingredientId)).toEqual(["egg", "flour", "salt"]);
    expect(merged.recipes[0].amountMultiplier).toBe(2);
    expect(test.ctx.db.select({ partial: shoppingListRecipes.partial }).from(shoppingListRecipes).get()?.partial).toBe(false);

    await ok(alice, "/clear", "POST");
    await ok(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["egg"] });
    const full = await addRecipe(alice, recipe.id, 1);
    expect(full.recipes[0].items.map((item) => item.ingredientId)).toEqual(["flour", "salt", "egg"]);
  });

  it("defaults the multiplier to 1 and rejects a bad one", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    expect((await addRecipe(alice, recipe.id)).recipes[0].amountMultiplier).toBe(1);
    expect((await call(alice, "/recipes", "POST", { recipeId: recipe.id, amountMultiplier: 0 })).status).toBe(400);
  });

  it("replaces the entry when the same recipe is added again", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const first = await addRecipe(alice, recipe.id, 1);
    await ok(alice, "/items/check", "POST", { ids: [first.recipes[0].items[0].id], checked: true });
    const second = await addRecipe(alice, recipe.id, 3);
    expect(second.recipes).toHaveLength(1);
    expect(second.recipes[0].id).not.toBe(first.recipes[0].id);
    expect(second.recipes[0].amountMultiplier).toBe(3);
    expect(second.recipes[0].items.every((item) => !item.checked)).toBe(true);
    expect(test.ctx.db.select().from(shoppingListItems).all()).toHaveLength(3);
  });

  it("answers 404 for a recipe the user cannot read, and for one that does not exist", async () => {
    const { alice, bob } = await setup();
    const priv = await createRecipe(alice);
    expect((await call(bob, "/recipes", "POST", { recipeId: priv.id })).status).toBe(404);
    expect((await call(bob, "/recipes", "POST", { recipeId: "nope" })).status).toBe(404);
    expect((await getList(bob)).recipes).toEqual([]);
  });

  it("accepts public recipes of others and keeps the snapshot when the recipe changes or goes", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice, { visibility: "public" });
    const list = await addRecipe(bob, recipe.id);
    expect(list.recipes[0].items).toHaveLength(3);
    const put = await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: recipeBody({ title: "Other", visibility: "public", ingredientCategories: [] }), cookie: alice.cookie });
    expect(put.status).toBe(200);
    expect((await getList(bob)).recipes[0]).toMatchObject({ recipeTitle: "Bread", recipeId: recipe.id });
    expect((await getList(bob)).recipes[0].items).toHaveLength(3);
    const del = await request(app, `/api/v1/recipes/${recipe.id}`, { method: "DELETE", cookie: alice.cookie });
    expect(del.status).toBe(204);
    const after = await getList(bob);
    expect(after.recipes[0]).toMatchObject({ recipeTitle: "Bread", recipeId: null });
    expect(after.recipes[0].items).toHaveLength(3);
  });

  it("gives each item its food: the ingredient's choice while the recipe still has it under that name, else its name's", async () => {
    const { alice } = await setup();
    const ingredients = [
      { id: "a", name: "Schalotten", amount: 2, unit: "", food: "red-onion" },
      { id: "b", name: "Zwiebel", amount: 1, unit: "", food: "none" },
      { id: "c", name: "Mehl", amount: 100, unit: "g" },
    ];
    const recipe = await createRecipe(alice, { language: "de", ingredientCategories: [{ name: "", ingredients }] });
    const list = await addRecipe(alice, recipe.id);
    expect(list.recipes[0].items.map((item) => [item.name, item.food?.id ?? null])).toEqual([["Schalotten", "red-onion"], ["Zwiebel", null], ["Mehl", "flour"]]);
    expect(list.recipes[0].items[0].food).toEqual({ id: "red-onion", aisle: "produce", names: { en: { name: "Red onion", plural: "Red onions" }, de: { name: "Rote Zwiebel", plural: "Rote Zwiebeln" } } });
    const renamed = ingredients.map((ingredient) => (ingredient.id === "a" ? { ...ingredient, name: "Lauch" } : ingredient));
    const put = await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: recipeBody({ language: "de", ingredientCategories: [{ name: "", ingredients: renamed }] }), cookie: alice.cookie });
    expect(put.status).toBe(200);
    // The item keeps its name, which is matched in the recipe's language now
    expect((await getList(alice)).recipes[0].items.map((item) => [item.name, item.food?.id ?? null])).toEqual([["Schalotten", "shallot"], ["Zwiebel", null], ["Mehl", "flour"]]);
    const withManual = await ok<ShoppingList>(alice, "/items", "POST", { name: "Milk" });
    expect(withManual.manual.map((item) => item.food?.aisle ?? null)).toEqual(["dairy"]);
    // Never stored with the snapshot, so a removal hands back only what the list keeps
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    expect(removal.removed.recipes[0].items.every((item) => !("food" in item))).toBe(true);
  });

  it("matches the names of manual items in the user's language", async () => {
    const { alice } = await setup();
    const manual = async (name: string) => (await ok<ShoppingList>(alice, "/items", "POST", { name })).manual.at(-1)?.food?.id ?? null;
    expect(await manual("Zwiebeln")).toBe("onion");
    expect(await manual("Toilet paper")).toBeNull();
    // "Chips" means several foods in English, which is looked in first without a language; in German it is crisps
    expect(await manual("Chips")).toBeNull();
    test.ctx.db.update(user).set({ locale: "de" }).where(eq(user.id, alice.id)).run();
    expect(await manual("Chips")).toBe("potato-chips");
  });

  it("lets a household member add a household recipe of another member", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const recipe = await createRecipe(alice, { visibility: "household" });
    expect((await addRecipe(bob, recipe.id)).recipes).toHaveLength(1);
  });
});

describe("servings, checking and manual items", () => {
  it("changes the multiplier of a recipe", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    const updated = await ok(alice, `/recipes/${list.recipes[0].id}`, "PATCH", { amountMultiplier: 2.5 });
    expect(updated.recipes[0].amountMultiplier).toBe(2.5);
    expect((await call(alice, `/recipes/${list.recipes[0].id}`, "PATCH", { amountMultiplier: 0 })).status).toBe(400);
    expect((await call(alice, "/recipes/nope", "PATCH", { amountMultiplier: 2 })).status).toBe(404);
  });

  it("checks and unchecks several items at once and skips unknown ids", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    const [flour, salt] = list.recipes[0].items;
    const checked = await ok(alice, "/items/check", "POST", { ids: [flour.id, salt.id, "gone"], checked: true });
    expect(checked.recipes[0].items.map((item) => item.checked)).toEqual([true, true, false]);
    const unchecked = await ok(alice, "/items/check", "POST", { ids: [salt.id], checked: false });
    expect(unchecked.recipes[0].items.map((item) => item.checked)).toEqual([true, false, false]);
    expect((await call(alice, "/items/check", "POST", { ids: [], checked: true })).status).toBe(400);
  });

  it("adds, edits and deletes manual items in order", async () => {
    const { alice } = await setup();
    await ok(alice, "/items", "POST", { name: "Milk" });
    const list = await ok(alice, "/items", "POST", { name: "Toilet paper", amount: 2, unit: "rolls" });
    expect(list.manual.map((item) => [item.name, item.amount, item.unit, item.listRecipeId, item.position])).toEqual([
      ["Milk", null, "", null, 0],
      ["Toilet paper", 2, "rolls", null, 1],
    ]);
    const edited = await ok(alice, `/items/${list.manual[0].id}`, "PATCH", { name: "Oat milk", amount: 1, unit: "l" });
    expect(edited.manual[0]).toMatchObject({ name: "Oat milk", amount: 1, unit: "l" });
    const partial = await ok(alice, `/items/${list.manual[0].id}`, "PATCH", { amount: 3 });
    expect(partial.manual[0]).toMatchObject({ name: "Oat milk", amount: 3, unit: "l" });
    const removal = await ok<ShoppingRemoval>(alice, `/items/${list.manual[1].id}`, "DELETE");
    expect(removal.list.manual).toHaveLength(1);
    expect(removal.removed.items.map((item) => item.name)).toEqual(["Toilet paper"]);
    expect((await call(alice, "/items", "POST", { name: " " })).status).toBe(400);
  });

  it("does not edit recipe items", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    expect((await call(alice, `/items/${list.recipes[0].items[0].id}`, "PATCH", { name: "Rye" })).status).toBe(400);
  });

  it("does not touch the items of another list", async () => {
    const { alice, bob } = await setup();
    const mine = await ok(alice, "/items", "POST", { name: "Milk" });
    const id = mine.manual[0].id;
    expect((await call(bob, `/items/${id}`, "PATCH", { name: "Mine now" })).status).toBe(404);
    expect((await call(bob, `/items/${id}`, "DELETE")).status).toBe(404);
    await ok(bob, "/items/check", "POST", { ids: [id], checked: true });
    expect((await getList(alice)).manual[0]).toMatchObject({ name: "Milk", checked: false });
  });
});

describe("removing and undo", () => {
  it("removes a recipe and restores it with the same ids and checked state", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id, 2);
    await ok(alice, "/items/check", "POST", { ids: [list.recipes[0].items[0].id], checked: true });
    const before = await getList(alice);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${before.recipes[0].id}`, "DELETE");
    expect(removal.list.recipes).toEqual([]);
    expect(removal.removed.recipes[0].items).toHaveLength(3);
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(before.recipes);
  });

  it("keeps a partial group partial through undo, so a merge from the meal plan still adds the rest", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const list = await ok<ShoppingList>(alice, "/recipes", "POST", { recipeId: recipe.id, ingredientIds: ["egg"] });
    expect(list.recipes[0].partial).toBe(true);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    expect(removal.removed.recipes[0].partial).toBe(true);
    const restored = await ok<ShoppingList>(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes[0].partial).toBe(true);
    const row = test.ctx.db.select().from(recipes).where(eq(recipes.id, recipe.id)).get()!;
    const merged = addRecipes(test.ctx, alice.id, [{ recipe: row, amountMultiplier: 1, planEntryIds: ["e1"] }], { merge: true });
    expect(merged.recipes[0].items.map((item) => item.ingredientId)).toEqual(["egg", "flour", "salt"]);
    expect(merged.recipes[0].partial).toBe(false);
  });

  it("does not link a restored group to a recipe the user cannot read", async () => {
    const { alice, bob } = await setup();
    const secret = await createRecipe(bob, { title: "Secret", visibility: "private" });
    const own = await createRecipe(alice);
    const group = (id: string, recipeId: string) => ({ id, recipeId, recipeTitle: "Made up", amountMultiplier: 1, amountsTo: { amount: 4, unit: "servings" }, position: 0, addedAt: new Date().toISOString(), items: [] });
    const restored = await ok(alice, "/restore", "POST", { removed: { recipes: [group("g1", secret.id), group("g2", own.id)], items: [] } });
    expect(restored.recipes.map((entry) => [entry.id, entry.recipeId])).toEqual([["g1", null], ["g2", own.id]]);
  });

  it("restores a deleted item into its recipe, and a recipe whose last item was deleted", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice, { ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "A", amount: 1, unit: "" }, { id: "b", name: "B", amount: 1, unit: "" }] }] })).id);
    const before = list.recipes[0];
    const first = await ok<ShoppingRemoval>(alice, `/items/${before.items[0].id}`, "DELETE");
    expect(first.list.recipes[0].items).toHaveLength(1);
    const second = await ok<ShoppingRemoval>(alice, `/items/${before.items[1].id}`, "DELETE");
    expect(second.list.recipes).toEqual([]);
    expect(second.removed.recipes[0].items).toHaveLength(1);
    await ok(alice, "/restore", "POST", { removed: second.removed });
    const restored = await ok(alice, "/restore", "POST", { removed: first.removed });
    expect(restored.recipes[0].items.map((item) => item.id).sort()).toEqual(before.items.map((item) => item.id).sort());
  });

  it("clears checked items, drops recipes left without open items, and undoes it", async () => {
    const { alice } = await setup();
    const bread = await addRecipe(alice, (await createRecipe(alice)).id);
    const soup = await addRecipe(alice, (await createRecipe(alice, { title: "Soup" })).id);
    await ok(alice, "/items", "POST", { name: "Milk" });
    const withManual = await getList(alice);
    const checkIds = [...bread.recipes[0].items.map((item) => item.id), soup.recipes[1].items[0].id, withManual.manual[0].id];
    await ok(alice, "/items/check", "POST", { ids: checkIds, checked: true });
    const before = await getList(alice);
    const removal = await ok<ShoppingRemoval>(alice, "/clear-checked", "POST");
    expect(removal.list.recipes.map((group) => [group.recipeTitle, group.items.length])).toEqual([["Soup", 2]]);
    expect(removal.list.manual).toEqual([]);
    expect(removal.removed.recipes.map((group) => group.recipeTitle)).toEqual(["Bread"]);
    expect(removal.removed.items.map((item) => item.name).sort()).toEqual(["Flour", "Milk"]);
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(before.recipes);
    expect(restored.manual).toEqual(before.manual);
  });

  it("also clears a recipe that has no items, and undoes it", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice, { ingredientCategories: [] })).id);
    expect(list.recipes[0].items).toEqual([]);
    const removal = await ok<ShoppingRemoval>(alice, "/clear-checked", "POST");
    expect(removal.list.recipes).toEqual([]);
    expect(removal.removed.recipes.map((group) => group.id)).toEqual([list.recipes[0].id]);
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(list.recipes);
  });

  it("restores an item with a blank name", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    test.ctx.db.update(shoppingListItems).set({ name: "" }).where(eq(shoppingListItems.id, list.recipes[0].items[1].id)).run();
    const before = await getList(alice);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${before.recipes[0].id}`, "DELETE");
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(before.recipes);
  });

  it("clears everything and undoes it", async () => {
    const { alice } = await setup();
    await addRecipe(alice, (await createRecipe(alice)).id);
    await ok(alice, "/items", "POST", { name: "Milk" });
    const before = await getList(alice);
    const removal = await ok<ShoppingRemoval>(alice, "/clear", "POST");
    expect(removal.list).toMatchObject({ recipes: [], manual: [] });
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toEqual(before.recipes);
    expect(restored.manual).toEqual(before.manual);
  });

  it("restoring twice changes nothing the second time", async () => {
    const { alice } = await setup();
    await addRecipe(alice, (await createRecipe(alice)).id);
    const removal = await ok<ShoppingRemoval>(alice, "/clear", "POST");
    const once = await ok(alice, "/restore", "POST", { removed: removal.removed });
    const twice = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(twice.recipes).toEqual(once.recipes);
    expect(test.ctx.db.select().from(shoppingListItems).all()).toHaveLength(3);
  });

  it("does not restore a recipe that was added again meanwhile", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const list = await addRecipe(alice, recipe.id);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    await addRecipe(alice, recipe.id, 2);
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes).toHaveLength(1);
    expect(restored.recipes[0].amountMultiplier).toBe(2);
  });

  it("restores a recipe whose original is gone without the link", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const list = await addRecipe(alice, recipe.id);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    await request(app, `/api/v1/recipes/${recipe.id}`, { method: "DELETE", cookie: alice.cookie });
    const restored = await ok(alice, "/restore", "POST", { removed: removal.removed });
    expect(restored.recipes[0]).toMatchObject({ recipeTitle: "Bread", recipeId: null });
  });

  it("cannot be used to take over ids of another list", async () => {
    const { alice, bob } = await setup();
    const theirs = await addRecipe(bob, (await createRecipe(bob)).id);
    const stolen = { recipes: [], items: [{ ...theirs.recipes[0].items[0], listRecipeId: theirs.recipes[0].id }] };
    const restored = await ok(alice, "/restore", "POST", { removed: stolen });
    expect(restored.recipes).toEqual([]);
    expect(restored.manual).toEqual([]);
    expect((await getList(bob)).recipes[0].items).toHaveLength(3);
  });

  it("rejects a malformed payload", async () => {
    const { alice } = await setup();
    expect((await call(alice, "/restore", "POST", { removed: { recipes: "x" } })).status).toBe(400);
  });

  it("rejects a group with a malformed addedAt", async () => {
    const { alice } = await setup();
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    const removal = await ok<ShoppingRemoval>(alice, `/recipes/${list.recipes[0].id}`, "DELETE");
    const removed = { ...removal.removed, recipes: removal.removed.recipes.map((group) => ({ ...group, addedAt: "nope" })) };
    const response = await call(alice, "/restore", "POST", { removed });
    expect(response.status).toBe(400);
    expect((await jsonOf(response)).error).toBe("validation_failed");
    expect((await ok(alice, "/restore", "POST", { removed: removal.removed })).recipes).toHaveLength(1);
  });
});

describe("own list and household list", () => {
  it("uses the household list while in a household, keeps the own list untouched and brings it back", async () => {
    const { alice, bob } = await setup();
    await ok(alice, "/items", "POST", { name: "My milk" });
    const own = await getList(alice);
    household([alice, bob]);
    const shared = await getList(alice);
    expect(shared.id).not.toBe(own.id);
    expect(shared).toMatchObject({ household: { id: "h", name: "Home" }, manual: [] });
    await ok(bob, "/items", "POST", { name: "Bread" });
    expect((await getList(alice)).manual.map((item) => item.name)).toEqual(["Bread"]);
    expect((await getList(bob)).id).toBe(shared.id);
    leaveHousehold(alice);
    const back = await getList(alice);
    expect(back).toEqual(own);
    expect((await getList(bob)).manual.map((item) => item.name)).toEqual(["Bread"]);
  });

  it("resolves the active list with one function", async () => {
    const { alice } = await setup();
    const own = activeListFor(test.ctx, alice.id);
    expect(own).toMatchObject({ ownerType: "user", ownerId: alice.id });
    household([alice]);
    expect(activeListFor(test.ctx, alice.id)).toMatchObject({ ownerType: "household", ownerId: "h" });
  });

  it("lets two members check different items without losing either", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const list = await addRecipe(alice, (await createRecipe(alice)).id);
    const [flour, salt, egg] = list.recipes[0].items;
    const responses = await Promise.all([call(alice, "/items/check", "POST", { ids: [flour.id], checked: true }), call(bob, "/items/check", "POST", { ids: [salt.id], checked: true }), call(bob, "/items", "POST", { name: "Milk" })]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 201]);
    const final = await getList(alice);
    expect(final.recipes[0].items.map((item) => [item.id, item.checked])).toEqual([[flour.id, true], [salt.id, true], [egg.id, false]]);
    expect(final.manual).toHaveLength(1);
    expect(final.version).toBe(list.version + 3);
  });
});

describe("live events", () => {
  function listen(topics: string[]) {
    const events: LiveEvent[] = [];
    test.ctx.live.hub.subscribe(topics, { onEvent: (event) => events.push(event), onClose: () => {} });
    return events;
  }

  it("goes to the user's topic without a household, with the new version", async () => {
    const { alice, bob } = await setup();
    const mine = listen([userTopic(alice.id)]);
    const theirs = listen([userTopic(bob.id)]);
    await ok(alice, "/items", "POST", { name: "Milk" });
    await ok(alice, "/clear", "POST");
    expect(theirs).toEqual([]);
    expect(mine.map((event) => [event.topic, event.type, event.payload])).toEqual([
      [userTopic(alice.id), "changed", { resource: "shoppingList", version: 1 }],
      [userTopic(alice.id), "changed", { resource: "shoppingList", version: 2 }],
    ]);
  });

  it("goes to the household topic for members, not to their own topic", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const shared = listen([householdTopic("h")]);
    const own = listen([userTopic(alice.id), userTopic(bob.id)]);
    await ok(alice, "/items", "POST", { name: "Milk" });
    expect(shared.map((event) => event.payload)).toEqual([{ resource: "shoppingList", version: 1 }]);
    expect(own).toEqual([]);
  });

  it("is not sent when the change is rejected", async () => {
    const { alice } = await setup();
    const mine = listen([userTopic(alice.id)]);
    await call(alice, "/recipes", "POST", { recipeId: "nope" });
    await call(alice, "/items", "POST", { name: "" });
    expect(mine).toEqual([]);
  });
});

describe("account deletion", () => {
  it("deletes the user's own list and leaves the household's", async () => {
    const { alice, bob } = await setup();
    await addRecipe(alice, (await createRecipe(alice)).id);
    household([alice, bob]);
    await ok(bob, "/items", "POST", { name: "Milk" });
    await deleteAccount(test.ctx, alice.id);
    const lists = test.ctx.db.select().from(shoppingLists).all();
    expect(lists.map((list) => [list.ownerType, list.ownerId])).toEqual([["household", "h"]]);
    expect(test.ctx.db.select().from(shoppingListRecipes).all()).toEqual([]);
    expect((await getList(bob)).manual).toHaveLength(1);
  });

  it("deletes the household's list with the last member's account", async () => {
    const { alice } = await setup();
    household([alice]);
    await ok(alice, "/items", "POST", { name: "Milk" });
    await deleteAccount(test.ctx, alice.id);
    expect(test.ctx.db.select().from(shoppingLists).all()).toEqual([]);
    expect(test.ctx.db.select().from(shoppingListItems).all()).toEqual([]);
  });
});

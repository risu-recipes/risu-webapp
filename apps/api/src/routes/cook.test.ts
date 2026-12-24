import type { CookResults, CookSuggestions } from "@risu/shared/cook";
import type { Staples } from "@risu/shared/foods/pantry";
import { defaultStaples } from "@risu/shared/foods/pantry";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdMembers, households, staples, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { deleteEmptyHousehold } from "../lib/households/households";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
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

/** Ingredient lines from "name amount unit" triples */
const lines = (...items: [string, number, string][]) => [{ name: "", ingredients: items.map(([name, amount, unit], index) => ({ id: `i${index}`, name, amount, unit })) }];

const omelette = lines(["Eggs", 3, ""], ["Spinach", 100, "g"], ["Feta", 50, "g"], ["Olive oil", 1, "tbsp"], ["Salt", 0, ""]);
const spanakopita = lines(["Spinach", 500, "g"], ["Feta", 200, "g"], ["Eggs", 2, ""], ["Onion", 1, ""], ["Filo pastry", 1, "pack"], ["Butter", 50, "g"], ["Dill", 1, "tsp"]);
const greekSalad = lines(["Tomatoes", 3, ""], ["Feta", 100, "g"], ["Red onion", 1, ""], ["Cucumber", 1, ""], ["Olive oil", 3, "tbsp"]);
const mushroomSoup = lines(["Mushrooms", 400, "g"], ["Heavy cream", 200, "ml"], ["Leek", 1, ""], ["Potatoes", 2, ""]);

const cook = async (user: TestUser, query: string) => {
  const response = await call(app, user, `/cook?${query}`);
  expect(response.status).toBe(200);
  return (await jsonOf(response)) as CookResults;
};
const titles = (results: CookResults) => ({
  ready: results.ready.map((match) => match.recipe.title),
  almost: results.almost.map((match) => match.recipe.title),
  twoMissing: results.twoMissing.map((match) => match.recipe.title),
});

function household(members: TestUser[]) {
  test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: members[0].id, timezone: "UTC" }).run();
  test.ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: "h", userId: member.id }))).run();
}

describe("recipes for what you have", () => {
  it("groups recipes by how many counted foods are missing, with what each uses and misses", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    await createRecipe(app, alice, { title: "Greek salad", ingredientCategories: greekSalad });
    await createRecipe(app, alice, { title: "Mushroom soup", ingredientCategories: mushroomSoup });
    const results = await cook(alice, "foods=egg,spinach,feta,onion");
    // Olive oil, salt and butter are staples; the dill is a teaspoon and does not count
    expect(titles(results)).toEqual({ ready: ["Omelette"], almost: ["Spanakopita"], twoMissing: ["Greek salad"] });
    expect(results.almost[0]).toMatchObject({ missing: ["filo-pastry"] });
    expect([...results.almost[0].uses].sort()).toEqual(["egg", "feta", "onion", "spinach"]);
    // You have onions and the salad wants red onion: that counts
    expect([...results.twoMissing[0].missing].sort()).toEqual(["cucumber", "tomato"]);
    expect(results.twoMissing[0].uses).toContain("red-onion");
  });

  it("lists nothing without foods, and ignores foods the list does not have", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    expect(titles(await cook(alice, ""))).toEqual({ ready: [], almost: [], twoMissing: [] });
    expect(titles(await cook(alice, "foods=no-such-food"))).toEqual({ ready: [], almost: [], twoMissing: [] });
  });

  it("needs at least one of your foods in the recipe", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Buttered water", ingredientCategories: lines(["Butter", 50, "g"], ["Water", 1, "l"]) });
    expect(titles(await cook(alice, "foods=egg"))).toEqual({ ready: [], almost: [], twoMissing: [] });
  });

  it("narrows to a category", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const category = (await jsonOf(await call(app, admin, "/admin/categories", { body: { name: "Brunch" } }))) as { id: string };
    await createRecipe(app, admin, { title: "Omelette", ingredientCategories: omelette, categoryIds: [category.id] });
    await createRecipe(app, admin, { title: "Plain omelette", ingredientCategories: omelette });
    expect(titles(await cook(admin, `foods=egg,spinach,feta&category=${category.id}`)).ready).toEqual(["Omelette"]);
  });

  it("counts tablespoons and sprigs, but not a teaspoon, drops or a pinch", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Herb cream", ingredientCategories: lines(["Heavy cream", 4, "tbsp"], ["Rosemary", 2, "sprigs"], ["Lemon juice", 3, "drops"], ["Nutmeg", 1, "pinch"], ["Dill", 1, "tsp"]) });
    const { almost } = await cook(alice, "foods=heavy-cream");
    expect(almost.map((match) => [match.recipe.title, match.uses, match.missing])).toEqual([["Herb cream", ["heavy-cream"], ["rosemary"]]]);
  });

  it("counts staples you changed and leaves out the ones you removed", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    await call(app, alice, "/staples", { method: "PUT", body: { foodIds: ["salt", "olive-oil", "filo-pastry"] } });
    const results = titles(await cook(alice, "foods=egg,spinach,feta,onion"));
    // Filo pastry is at home now, but butter no longer is
    expect(results).toEqual({ ready: ["Omelette"], almost: ["Spanakopita"], twoMissing: [] });
    expect((await cook(alice, "foods=egg,spinach,feta,onion")).almost[0].missing).toEqual(["butter"]);
  });

  it("does not let a staple stand for a more specific kind of it, but a staple kind stands for the general food", async () => {
    const alice = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Palm sugar eggs", ingredientCategories: lines(["Eggs", 4, ""], ["Palm sugar", 50, "g"], ["Truffle oil", 20, "ml"], ["Bread flour", 200, "g"]) });
    await createRecipe(app, alice, { title: "Sea salt eggs", ingredientCategories: lines(["Eggs", 4, ""], ["Salt", 10, "g"]) });
    // Sugar, olive oil and flour are staples, yet palm sugar, truffle oil and bread flour are still missing
    const results = await cook(alice, "foods=egg");
    expect(titles(results)).toEqual({ ready: ["Sea salt eggs"], almost: [], twoMissing: [] });
    await call(app, alice, "/staples", { method: "PUT", body: { foodIds: ["sea-salt"] } });
    expect(titles(await cook(alice, "foods=egg")).ready).toEqual(["Sea salt eggs"]);
  });

  describe("whose recipes", () => {
    it("takes your own, your household's and your saved recipes, and with everyone the public ones too", async () => {
      const [alice, bob, carol, dave] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
      household([alice, bob]);
      await createRecipe(app, alice, { title: "Own private", ingredientCategories: omelette });
      await createRecipe(app, bob, { title: "Household", visibility: "household", ingredientCategories: omelette });
      await createRecipe(app, bob, { title: "Bob private", ingredientCategories: omelette });
      const saved = await createRecipe(app, carol, { title: "Saved public", visibility: "public", ingredientCategories: omelette });
      await call(app, alice, `/recipes/${saved.id}/save`, { method: "PUT" });
      await createRecipe(app, carol, { title: "Other public", visibility: "public", ingredientCategories: omelette });
      await createRecipe(app, carol, { title: "Carol private", ingredientCategories: omelette });
      await createRecipe(app, dave, { title: "Banned public", visibility: "public", ingredientCategories: omelette });
      test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, dave.id)).run();

      expect(titles(await cook(alice, "foods=egg,spinach,feta")).ready.sort()).toEqual(["Household", "Own private", "Saved public"]);
      expect(titles(await cook(alice, "foods=egg,spinach,feta&scope=everyone")).ready.sort()).toEqual(["Household", "Other public", "Own private", "Saved public"]);
      // Someone outside the household sees none of it but the public ones
      expect(titles(await cook(carol, "foods=egg,spinach,feta&scope=everyone")).ready.sort()).toEqual(["Carol private", "Other public", "Saved public"]);
    });

    it("gives an admin no extra recipes", async () => {
      const admin = await createTestUser(test.ctx, { role: "admin" });
      const alice = await createTestUser(test.ctx);
      await createRecipe(app, alice, { title: "Private", ingredientCategories: omelette });
      expect(titles(await cook(admin, "foods=egg&scope=everyone")).ready).toEqual([]);
    });
  });

  it("refuses visitors, banned users and a bad scope", async () => {
    const banned = await createTestUser(test.ctx, { banned: true });
    const alice = await createTestUser(test.ctx);
    for (const path of ["/cook?foods=egg", "/cook/suggestions", "/staples"]) {
      expect((await call(app, undefined, path)).status).toBe(401);
      expect((await call(app, banned, path)).status).toBe(403);
    }
    expect((await call(app, undefined, "/staples", { method: "PUT", body: { foodIds: [] } })).status).toBe(401);
    expect((await call(app, alice, "/cook?scope=all")).status).toBe(400);
  });
});

describe("the foods your recipes use most", () => {
  it("counts the foods of your library, most used first, without staples and small measures", async () => {
    const alice = await createTestUser(test.ctx);
    const bob = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    await createRecipe(app, bob, { title: "Soup", ingredientCategories: mushroomSoup });
    const { foodIds } = (await jsonOf(await call(app, alice, "/cook/suggestions"))) as CookSuggestions;
    expect(foodIds.slice(0, 3).sort()).toEqual(["egg", "feta", "spinach"]);
    expect(foodIds).toContain("filo-pastry");
    for (const left of ["olive-oil", "salt", "butter", "dill", "mushroom"]) expect(foodIds).not.toContain(left);
  });

  it("answers at most 20 foods", async () => {
    const alice = await createTestUser(test.ctx);
    const names = ["Eggs", "Spinach", "Feta", "Onion", "Filo pastry", "Tomatoes", "Cucumber", "Mushrooms", "Heavy cream", "Leek", "Potatoes", "Carrots", "Garlic", "Rice", "Zucchini", "Broccoli", "Cauliflower", "Milk", "Lentils", "Chickpeas", "Parsley", "Basil", "Eggplant"];
    await createRecipe(app, alice, { title: "Everything", ingredientCategories: lines(...names.map((name): [string, number, string] => [name, 100, "g"])) });
    expect(((await jsonOf(await call(app, alice, "/cook/suggestions"))) as CookSuggestions).foodIds).toHaveLength(20);
  });

  it("leaves out recipes the reader rules hide, like a banned household member's public ones", async () => {
    const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
    household([alice, bob]);
    await createRecipe(app, bob, { title: "Soup", visibility: "public", ingredientCategories: mushroomSoup });
    const suggested = async () => ((await jsonOf(await call(app, alice, "/cook/suggestions"))) as CookSuggestions).foodIds;
    expect(await suggested()).toContain("mushroom");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, bob.id)).run();
    expect(await suggested()).toEqual([]);
  });
});

describe("staples", () => {
  const staplesOf = async (user: TestUser) => (await jsonOf(await call(app, user, "/staples"))) as Staples;

  it("starts with the basics and keeps what you set, dropping unknown and repeated foods", async () => {
    const alice = await createTestUser(test.ctx);
    expect(await staplesOf(alice)).toEqual({ foodIds: [...defaultStaples], household: false });
    const response = await call(app, alice, "/staples", { method: "PUT", body: { foodIds: ["salt", "garlic", "salt", "no-such-food"] } });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toEqual({ foodIds: ["salt", "garlic"], household: false });
    expect((await staplesOf(alice)).foodIds).toEqual(["salt", "garlic"]);
    expect((await call(app, alice, "/staples", { method: "PUT", body: { foodIds: "salt" } })).status).toBe(400);
  });

  it("are shared by the household and come back as your own when you leave", async () => {
    const [alice, bob, carol] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
    await call(app, alice, "/staples", { method: "PUT", body: { foodIds: ["garlic"] } });
    household([alice, bob]);
    expect(await staplesOf(alice)).toEqual({ foodIds: [...defaultStaples], household: true });
    await call(app, bob, "/staples", { method: "PUT", body: { foodIds: ["vinegar"] } });
    expect((await staplesOf(alice)).foodIds).toEqual(["vinegar"]);
    // Someone else keeps their own
    expect((await staplesOf(carol)).foodIds).toEqual([...defaultStaples]);
    test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, alice.id)).run();
    expect(await staplesOf(alice)).toEqual({ foodIds: ["garlic"], household: false });
  });

  it("go with the account and with the household", async () => {
    await createTestUser(test.ctx, { role: "admin" });
    const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
    await call(app, alice, "/staples", { method: "PUT", body: { foodIds: ["garlic"] } });
    household([bob]);
    await call(app, bob, "/staples", { method: "PUT", body: { foodIds: ["vinegar"] } });
    await deleteAccount(test.ctx, alice.id);
    expect(test.ctx.db.select().from(staples).where(and(eq(staples.ownerType, "user"), eq(staples.ownerId, alice.id))).all()).toEqual([]);
    test.ctx.db.transaction((tx) => deleteEmptyHousehold(tx, "h"));
    expect(test.ctx.db.select().from(staples).where(eq(staples.ownerType, "household")).all()).toEqual([]);
  });
});

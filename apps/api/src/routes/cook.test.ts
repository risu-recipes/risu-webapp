import type { CookResults, CookSuggestions, SimilarRecipes } from "@risu/shared/cook";
import type { Staples } from "@risu/shared/foods/pantry";
import { fewMatches, maxWithClosest } from "@risu/shared/cook";
import { defaultStaples } from "@risu/shared/foods/pantry";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdMembers, households, staples, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { deleteEmptyHousehold } from "../lib/households/households";
import { updateSettings } from "../lib/instance/settings";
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

  describe("when few or none match", () => {
    const vegetables = ["Carrots", "Leek", "Mushrooms", "Potatoes", "Cucumber", "Tomatoes"];
    const stew = (...names: string[]) => lines(...names.map((name): [string, number, string] => [name, 100, "g"]));
    const closest = (results: CookResults) => results.closest.map((match) => [match.recipe.title, match.missing.length]);

    it("lists the closest recipes: the fewest foods missing first, then the most used, then by title", async () => {
      const alice = await createTestUser(test.ctx);
      await createRecipe(app, alice, { title: "Five", ingredientCategories: stew("Eggs", ...vegetables.slice(0, 5)) });
      await createRecipe(app, alice, { title: "Three B", ingredientCategories: stew("Eggs", ...vegetables.slice(0, 3)) });
      await createRecipe(app, alice, { title: "Three A", ingredientCategories: stew("Eggs", ...vegetables.slice(1, 4)) });
      await createRecipe(app, alice, { title: "Three, two used", ingredientCategories: stew("Eggs", "Feta", ...vegetables.slice(0, 3)) });
      await createRecipe(app, alice, { title: "Unrelated", ingredientCategories: stew(...vegetables) });
      const results = await cook(alice, "foods=egg,feta");
      expect(titles(results)).toEqual({ ready: [], almost: [], twoMissing: [] });
      expect(closest(results)).toEqual([["Three, two used", 3], ["Three A", 3], ["Three B", 3], ["Five", 5]]);
      expect([...results.closest[2].missing].sort()).toEqual(["carrot", "leek", "mushroom"]);
    });

    it("lists them beside a few matches, ten in all, and leaves them out once there are enough", async () => {
      const alice = await createTestUser(test.ctx);
      for (let index = 0; index < maxWithClosest + 2; index++) await createRecipe(app, alice, { title: `Stew ${index}`, ingredientCategories: stew("Eggs", ...vegetables) });
      for (let matches = 1; matches <= fewMatches; matches++) {
        await createRecipe(app, alice, { title: `Match ${matches}`, ingredientCategories: stew("Eggs", ...vegetables.slice(0, matches % 3)) });
        const { ready, almost, twoMissing, closest } = await cook(alice, "foods=egg");
        expect(ready.length + almost.length + twoMissing.length).toBe(matches);
        expect(closest).toHaveLength(matches < fewMatches ? maxWithClosest - matches : 0);
        expect(closest.every(({ missing }) => missing.length === vegetables.length)).toBe(true);
      }
    });

    it("lists at most ten, and none that use none of the foods", async () => {
      const alice = await createTestUser(test.ctx);
      for (let index = 0; index < 12; index++) await createRecipe(app, alice, { title: `Stew ${index}`, ingredientCategories: stew("Eggs", ...vegetables) });
      expect((await cook(alice, "foods=egg")).closest).toHaveLength(maxWithClosest);
      expect((await cook(alice, "foods=feta")).closest).toEqual([]);
    });

    it("takes them from the scope, and only what the viewer can read", async () => {
      const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
      await createRecipe(app, alice, { title: "Own", ingredientCategories: stew("Eggs", ...vegetables) });
      await createRecipe(app, bob, { title: "Public", visibility: "public", ingredientCategories: stew("Eggs", ...vegetables.slice(0, 4)) });
      await createRecipe(app, bob, { title: "Private", ingredientCategories: stew("Eggs", ...vegetables.slice(0, 3)) });
      expect(closest(await cook(alice, "foods=egg"))).toEqual([["Own", 6]]);
      expect(closest(await cook(alice, "foods=egg&scope=everyone"))).toEqual([["Public", 4], ["Own", 6]]);
    });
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

describe("the foods recipes use most", () => {
  const suggested = async (user: TestUser) => ((await jsonOf(await call(app, user, "/cook/suggestions"))) as CookSuggestions).foodIds;

  it("counts the foods of your library first, most used first, without staples and small measures", async () => {
    const alice = await createTestUser(test.ctx);
    const bob = await createTestUser(test.ctx);
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    await createRecipe(app, bob, { title: "Soup", ingredientCategories: mushroomSoup });
    const foodIds = await suggested(alice);
    expect(foodIds.slice(0, 3).sort()).toEqual(["egg", "feta", "spinach"]);
    expect(foodIds).toContain("filo-pastry");
    for (const left of ["olive-oil", "salt", "butter", "dill", "mushroom"]) expect(foodIds).not.toContain(left);
  });

  it("goes on with everyone's public recipes, so there is something to tap without recipes of your own", async () => {
    const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    for (const title of ["One", "Two"]) await createRecipe(app, bob, { title, visibility: "public", ingredientCategories: mushroomSoup });
    expect((await suggested(alice)).slice(0, 3).sort()).toEqual(["egg", "feta", "spinach"]);
    expect((await suggested(alice)).slice(3).sort()).toEqual(["heavy-cream", "leek", "mushroom", "potato"]);
  });

  it("answers at most eight foods of a group", async () => {
    const alice = await createTestUser(test.ctx);
    const vegetables = ["Spinach", "Onion", "Tomatoes", "Cucumber", "Mushrooms", "Leek", "Potatoes", "Carrots", "Garlic", "Zucchini"];
    await createRecipe(app, alice, { title: "Everything", ingredientCategories: lines(...[...vegetables, "Eggs", "Feta", "Rice"].map((name): [string, number, string] => [name, 100, "g"])) });
    const foodIds = await suggested(alice);
    expect(foodIds).toHaveLength(11);
    for (const other of ["egg", "feta", "rice"]) expect(foodIds).toContain(other);
  });

  it("leaves out recipes the reader rules hide, like a banned household member's public ones", async () => {
    const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
    household([alice, bob]);
    await createRecipe(app, bob, { title: "Soup", visibility: "public", ingredientCategories: mushroomSoup });
    expect(await suggested(alice)).toContain("mushroom");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, bob.id)).run();
    expect(await suggested(alice)).toEqual([]);
  });
});

describe("recipes like others", () => {
  const similar = async (user: TestUser | undefined, query: string) => {
    const response = await call(app, user, `/cook/similar?${query}`);
    expect(response.status).toBe(200);
    const { picked, matches } = (await jsonOf(response)) as SimilarRecipes;
    return { picked: picked.map((recipe) => recipe.title), titles: matches.map((match) => match.recipe.title), matches };
  };

  it("lists the most similar first with the foods shared, without the picked ones, staples and unrelated recipes", async () => {
    const alice = await createTestUser(test.ctx);
    const pie = await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Greek salad", ingredientCategories: greekSalad });
    await createRecipe(app, alice, { title: "Mushroom soup", ingredientCategories: mushroomSoup });
    const { picked, titles, matches } = await similar(alice, `recipes=${pie.id}`);
    expect(picked).toEqual(["Spanakopita"]);
    expect(titles).toEqual(["Omelette", "Greek salad"]);
    expect([...matches[0].shares].sort()).toEqual(["egg", "feta", "spinach"]);
    // The pie's onion stands for the salad's red onion, named as the salad has it
    expect([...matches[1].shares].sort()).toEqual(["feta", "red-onion"]);
    expect((await similar(alice, `recipes=${pie.id}&limit=1`)).titles).toEqual(["Omelette"]);
  });

  it("compares with several picked recipes", async () => {
    const alice = await createTestUser(test.ctx);
    const pie = await createRecipe(app, alice, { title: "Spanakopita", ingredientCategories: spanakopita });
    const soup = await createRecipe(app, alice, { title: "Mushroom soup", ingredientCategories: mushroomSoup });
    await createRecipe(app, alice, { title: "Omelette", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Mushroom cream", ingredientCategories: lines(["Mushrooms", 400, "g"], ["Heavy cream", 200, "ml"]) });
    const { picked, titles } = await similar(alice, `recipes=${soup.id},${pie.id}`);
    expect(picked).toEqual(["Mushroom soup", "Spanakopita"]);
    expect([...titles].sort()).toEqual(["Mushroom cream", "Omelette"]);
  });

  it("counts a shared category and time as the same kind of dish", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const category = (await jsonOf(await call(app, admin, "/admin/categories", { body: { name: "Soup" } }))) as { id: string };
    const soup = await createRecipe(app, admin, { title: "Mushroom soup", ingredientCategories: mushroomSoup, categoryIds: [category.id], cookingTime: 1800 });
    await createRecipe(app, admin, { title: "Tomato soup", ingredientCategories: lines(["Tomatoes", 5, ""]), categoryIds: [category.id], cookingTime: 1800 });
    await createRecipe(app, admin, { title: "Tomato salad", ingredientCategories: lines(["Tomatoes", 5, ""]), cookingTime: 1800 });
    const { matches } = await similar(admin, `recipes=${soup.id}`);
    expect(matches.map((match) => [match.recipe.title, match.shares])).toEqual([["Tomato soup", []]]);
  });

  it("searches what the viewer can read, in the scope, and nobody else's private recipes", async () => {
    updateSettings(test.ctx, { publicContent: true });
    const [alice, bob, carol, dave] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
    household([alice, bob]);
    const own = await createRecipe(app, alice, { title: "Own", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Own private", ingredientCategories: omelette });
    await createRecipe(app, bob, { title: "Household", visibility: "household", ingredientCategories: omelette });
    await createRecipe(app, bob, { title: "Bob private", ingredientCategories: omelette });
    const open = await createRecipe(app, carol, { title: "Public", visibility: "public", ingredientCategories: omelette });
    await createRecipe(app, carol, { title: "Carol private", ingredientCategories: omelette });
    await createRecipe(app, dave, { title: "Banned public", visibility: "public", ingredientCategories: omelette });
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, dave.id)).run();

    expect((await similar(alice, `recipes=${own.id}`)).titles).toEqual(["Household", "Own private", "Public"]);
    expect((await similar(alice, `recipes=${own.id}&scope=mine`)).titles).toEqual(["Household", "Own private"]);
    // Someone else's recipe can be picked while only the library is searched
    expect((await similar(alice, `recipes=${open.id}&scope=mine`)).titles).toEqual(["Household", "Own", "Own private"]);
    expect((await similar(carol, `recipes=${open.id}`)).titles).toEqual(["Carol private"]);
    // Visitors only ever compare public recipes
    expect((await similar(undefined, `recipes=${open.id}`)).titles).toEqual([]);
  });

  it("finds a recipe of yours similar whichever recipes are searched, however common its foods are in everyone's", async () => {
    const [alice, bob] = [await createTestUser(test.ctx), await createTestUser(test.ctx)];
    const eggsAndOnion = lines(["Eggs", 3, ""], ["Onion", 1, ""], ["Potatoes", 500, "g"]);
    const pick = await createRecipe(app, alice, { title: "Tortilla", ingredientCategories: eggsAndOnion });
    await createRecipe(app, alice, { title: "Egg and onion", ingredientCategories: lines(["Eggs", 3, ""], ["Onion", 1, ""], ["Rice", 200, "g"], ["Leek", 1, ""]) });
    const both = async () => [await similar(alice, `recipes=${pick.id}&scope=mine`), await similar(alice, `recipes=${pick.id}`)].map(({ titles }) => titles.includes("Egg and onion"));
    expect(await both()).toEqual([true, true]);
    for (let index = 0; index < 30; index++) await createRecipe(app, bob, { title: `Public ${index}`, visibility: "public", ingredientCategories: lines(["Eggs", 3, ""], ["Onion", 1, ""], [index % 2 ? "Mushrooms" : "Cucumber", 1, ""]) });
    const [mine, everyone] = await both();
    expect(mine).toBe(everyone);
  });

  it("answers the same for a recipe that cannot be read as for one that does not exist", async () => {
    updateSettings(test.ctx, { publicContent: true });
    const [alice, bob, admin] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx, { role: "admin" })];
    const secret = await createRecipe(app, alice, { title: "Private", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Public", visibility: "public", ingredientCategories: omelette });
    for (const viewer of [bob, admin, undefined]) {
      const [hidden, unknown] = [await call(app, viewer, `/cook/similar?recipes=${secret.id}`), await call(app, viewer, "/cook/similar?recipes=no-such-recipe")];
      expect(await jsonOf(hidden)).toEqual({ picked: [], matches: [] });
      expect([hidden.status, await jsonOf(unknown)]).toEqual([unknown.status, { picked: [], matches: [] }]);
    }
    const open = await createRecipe(app, bob, { title: "Open", visibility: "public", ingredientCategories: omelette });
    expect((await similar(bob, `recipes=${secret.id},${open.id}`)).picked).toEqual(["Open"]);
  });

  it("is open to visitors only while public content is, and never for a library", async () => {
    updateSettings(test.ctx, { publicContent: true });
    const [alice, banned] = [await createTestUser(test.ctx), await createTestUser(test.ctx, { banned: true })];
    const open = await createRecipe(app, alice, { title: "Omelette", visibility: "public", ingredientCategories: omelette });
    await createRecipe(app, alice, { title: "Spanakopita", visibility: "public", ingredientCategories: spanakopita });
    expect((await similar(undefined, `recipes=${open.id}`)).titles).toEqual(["Spanakopita"]);
    expect((await call(app, undefined, `/cook/similar?recipes=${open.id}&scope=mine`)).status).toBe(401);
    expect((await call(app, banned, `/cook/similar?recipes=${open.id}`)).status).toBe(403);
    updateSettings(test.ctx, { publicContent: false });
    expect((await call(app, undefined, `/cook/similar?recipes=${open.id}`)).status).toBe(401);
    expect((await similar(alice, `recipes=${open.id}`)).titles).toEqual(["Spanakopita"]);
  });

  it("refuses a search without recipes, a bad scope and a bad limit", async () => {
    const alice = await createTestUser(test.ctx);
    for (const query of ["", "recipes=", "recipes=a&scope=all", "recipes=a&limit=0"]) expect((await call(app, alice, `/cook/similar?${query}`)).status).toBe(400);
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

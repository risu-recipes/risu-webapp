import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeSummary } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { migrationsFolder } from "../db/migrate";
import { categories, recipeCategories, recipes, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { updateSettings } from "../lib/instance/settings";
import { matchQueryOf } from "../lib/recipes/search";
import { call, createPublicRecipe, createRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const anna = await createTestUser(test.ctx);
  const leo = await createTestUser(test.ctx);
  return { admin, anna, leo };
}

const ingredients = (...names: string[]) => [{ name: "", ingredients: names.map((name, index) => ({ id: `i${index}`, name, amount: 1, unit: "l" })) }];

const discover = async (user: TestUser | undefined, query = "") => (await jsonOf(await call(app, user, `/discover${query}`))) as Page<RecipeSummary>;
const titles = (page: Page<RecipeSummary>) => page.items.map((item) => item.title);

describe("matchQueryOf", () => {
  it("quotes every word and makes the last a prefix", () => {
    expect(matchQueryOf("green thai cur")).toBe("\"green\" AND \"thai\" AND \"cur\"*");
  });

  it("drops operators and quotes", () => {
    expect(matchQueryOf("soup\" OR * NEAR(a b) -x")).toBe("\"soup\" AND \"OR\" AND \"NEAR\" AND \"a\" AND \"b\" AND \"x\"*");
  });

  it("asks for a default category in the other languages too, once its name is whole", () => {
    expect(matchQueryOf("Breakfast egg")).toBe("(\"Breakfast\" OR categories : \"frühstück\") AND \"egg\"*");
    expect(matchQueryOf("Frühstück")).toBe("(\"Frühstück\"* OR categories : \"breakfast\")");
    expect(matchQueryOf("breakf")).toBe("\"breakf\"*");
  });

  it("reads letters whose accents were typed on their own", () => {
    expect(matchQueryOf("Fru\u0308hstu\u0308ck")).toBe(matchQueryOf("Frühstück"));
  });

  it("is null without words", () => {
    expect(matchQueryOf("  ")).toBeNull();
    expect(matchQueryOf("\"*\"")).toBeNull();
    expect(matchQueryOf(undefined)).toBeNull();
  });
});

describe("GET /discover", () => {
  it("lists the public recipes of everyone else, never own, private or household ones", async () => {
    const { admin, anna, leo } = await setup();
    await createPublicRecipe(app, anna, "Anna public");
    await createRecipe(app, anna, { title: "Anna private", visibility: "private" });
    await createRecipe(app, anna, { title: "Anna household", visibility: "household" });
    await createPublicRecipe(app, leo, "Leo public");
    expect(titles(await discover(anna))).toEqual(["Leo public"]);
    expect(titles(await discover(leo))).toEqual(["Anna public"]);
    expect(titles(await discover(admin)).sort()).toEqual(["Anna public", "Leo public"]);
  });

  it("adds the household recipes of the viewer's household, for its members only", async () => {
    const { anna, leo } = await setup();
    const mia = await createTestUser(test.ctx);
    createHousehold(test.ctx, [anna, leo]);
    await createPublicRecipe(app, anna, "Anna public");
    await createRecipe(app, anna, { title: "Anna private", visibility: "private" });
    await createRecipe(app, anna, { title: "Anna household", visibility: "household" });
    await createRecipe(app, leo, { title: "Leo household", visibility: "household" });
    await createRecipe(app, mia, { title: "Mia household", visibility: "household" });
    expect(titles(await discover(leo)).sort()).toEqual(["Anna household", "Anna public"]);
    expect(titles(await discover(anna)).sort()).toEqual(["Leo household"]);
    expect(titles(await discover(mia)).sort()).toEqual(["Anna public"]);
    // Search narrows them too; a member's profile still only shows the public ones
    expect(titles(await discover(leo, "?q=household")).sort()).toEqual(["Anna household"]);
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined))).toEqual(["Anna public"]);
    const profile = await jsonOf(await call(app, leo, `/users/${anna.id}/profile`));
    expect((profile.recipes.items as { title: string }[]).map((item) => item.title)).toEqual(["Anna public"]);
  });

  it("sends summaries with owner, community rating and saved flag", async () => {
    const { anna, leo } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Soup");
    await call(app, leo, `/recipes/${recipe.id}/rating`, { method: "PUT", body: { stars: 4 } });
    await call(app, leo, `/recipes/${recipe.id}/save`, { method: "PUT" });
    const [item] = (await discover(leo)).items;
    expect(item).toMatchObject({ title: "Soup", owner: { id: anna.id }, community: { average: 4, count: 1, mine: 4 }, saved: true });
    expect(item).not.toHaveProperty("stepCategories");
  });

  it("gives visitors every public recipe, as the older /recipes?scope=public does, which also keeps a member's own", async () => {
    const { anna, leo } = await setup();
    await createPublicRecipe(app, anna, "Anna public");
    await createRecipe(app, anna, { title: "Anna household", visibility: "household" });
    await createPublicRecipe(app, leo, "Leo public");
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined)).sort()).toEqual(["Anna public", "Leo public"]);
    expect(titles((await jsonOf(await call(app, undefined, "/recipes?scope=public"))) as Page<RecipeSummary>).sort()).toEqual(["Anna public", "Leo public"]);
    expect(titles((await jsonOf(await call(app, anna, "/recipes?scope=public"))) as Page<RecipeSummary>).sort()).toEqual(["Anna public", "Leo public"]);
  });

  it("follows the public content switch for visitors", async () => {
    const { anna } = await setup();
    await createPublicRecipe(app, anna, "Soup");
    expect((await call(app, undefined, "/discover")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined))).toEqual(["Soup"]);
  });

  it("needs an account that is not banned", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, banned, "/discover")).status).toBe(403);
  });

  it("hides recipes of banned owners but keeps those of deleted users", async () => {
    const { anna, leo, admin } = await setup();
    await createPublicRecipe(app, anna, "Anna soup");
    await createPublicRecipe(app, leo, "Leo soup");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, anna.id)).run();
    expect(titles(await discover(admin))).toEqual(["Leo soup"]);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, anna.id)).run();
    await deleteAccount(test.ctx, anna.id);
    const page = await discover(admin);
    expect(titles(page).sort()).toEqual(["Anna soup", "Leo soup"]);
    expect(page.items.find((item) => item.title === "Anna soup")?.owner.id).toBe("deleted-user");
  });

  it("shows recipes of an owner again once a temporary ban has ended, before they sign in", async () => {
    const { anna, leo, admin } = await setup();
    await createPublicRecipe(app, anna, "Anna soup");
    await createPublicRecipe(app, leo, "Leo soup");
    const ban = (banExpires: Date) => test.ctx.db.update(userTable).set({ banned: true, banExpires }).where(eq(userTable.id, anna.id)).run();
    ban(new Date(Date.now() + 60_000));
    expect(titles(await discover(admin))).toEqual(["Leo soup"]);
    ban(new Date(Date.now() - 60_000));
    expect(titles(await discover(admin)).sort()).toEqual(["Anna soup", "Leo soup"]);
  });

  it("hides recipes of banned owners from the public recipe list too", async () => {
    const { anna, leo, admin } = await setup();
    await createPublicRecipe(app, anna, "Anna soup");
    await createPublicRecipe(app, leo, "Leo soup");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, anna.id)).run();
    const listed = async () => titles((await jsonOf(await call(app, admin, "/recipes?scope=public"))) as Page<RecipeSummary>);
    expect(await listed()).toEqual(["Leo soup"]);
    updateSettings(test.ctx, { publicContent: true });
    const forVisitors = (await jsonOf(await call(app, undefined, "/recipes?scope=public"))) as Page<RecipeSummary>;
    expect(titles(forVisitors)).toEqual(["Leo soup"]);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, anna.id)).run();
    await deleteAccount(test.ctx, anna.id);
    expect((await listed()).sort()).toEqual(["Anna soup", "Leo soup"]);
  });

  it("pages the results", async () => {
    const { anna, leo: viewer } = await setup();
    for (const title of ["A", "B", "C"]) {
      await createPublicRecipe(app, anna, title);
    }
    const second = await discover(viewer, "?sort=title&pageSize=2&page=2");
    expect(titles(second)).toEqual(["C"]);
    expect(second.total).toBe(3);
  });

  it("puts the best rated first and unrated ones last, or with a search the best match, unless a sort is asked for", async () => {
    const { admin, anna, leo } = await setup();
    const good = await createPublicRecipe(app, anna, "Good soup");
    await createPublicRecipe(app, anna, "Bread", { ingredientCategories: ingredients("Soup powder") });
    const best = await createPublicRecipe(app, anna, "Best cake");
    await createPublicRecipe(app, anna, "Newest cake");
    await call(app, leo, `/recipes/${good.id}/rating`, { method: "PUT", body: { stars: 3 } });
    await call(app, leo, `/recipes/${best.id}/rating`, { method: "PUT", body: { stars: 5 } });
    expect(titles(await discover(admin)).slice(0, 2)).toEqual(["Best cake", "Good soup"]);
    expect(titles(await discover(admin, "?sort=newest"))).not.toEqual(titles(await discover(admin)));
    expect(titles(await discover(admin, "?q=soup"))).toEqual(titles(await discover(admin, "?q=soup&sort=relevance")));
    expect(titles(await discover(admin, "?q=cake&sort=rating"))).toEqual(["Best cake", "Newest cake"]);
  });

  it("filters by language and category", async () => {
    const { admin, anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Soup");
    await createPublicRecipe(app, anna, "Suppe", { language: "de" });
    expect(titles(await discover(viewer, "?language=de"))).toEqual(["Suppe"]);
    expect(titles(await discover(viewer, "?language=en"))).toEqual(["Soup"]);
    expect((await call(app, anna, "/discover?language=!!")).status).toBe(400);
    const category = (await jsonOf(await call(app, admin, "/admin/categories", { body: { name: "Test dish" } }))) as { id: string };
    expect(category).toMatchObject({ name: "Test dish" });
    const [first] = (await discover(viewer, "?sort=title")).items;
    const recipe = (await jsonOf(await call(app, anna, `/recipes/${first.id}`))) as Recipe;
    await updateRecipe(app, anna, recipe, { categoryIds: [category.id] });
    expect(titles(await discover(viewer, `?category=${category.id}`))).toEqual([recipe.title]);
  });
});

describe("search", () => {
  it("matches title, description and ingredient names, not step text", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Pancakes");
    await createPublicRecipe(app, anna, "Plain", { description: "Sweet breakfast" });
    await createPublicRecipe(app, anna, "Salad", { ingredientCategories: ingredients("Cucumber", "Feta cheese") });
    await createPublicRecipe(app, anna, "Toast", { stepCategories: [{ steps: [{ id: "s1", text: "Grill the halloumi" }] }] });
    expect(titles(await discover(viewer, "?q=pancakes"))).toEqual(["Pancakes"]);
    expect(titles(await discover(viewer, "?q=breakfast"))).toEqual(["Plain"]);
    expect(titles(await discover(viewer, "?q=feta"))).toEqual(["Salad"]);
    expect(titles(await discover(viewer, "?q=halloumi"))).toEqual([]);
  });

  it("matches the beginning of the last word and every other word fully", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Green Thai curry");
    await createPublicRecipe(app, anna, "Green beans");
    expect(titles(await discover(viewer, "?q=gre"))).toHaveLength(2);
    expect(titles(await discover(viewer, "?q=green%20cur"))).toEqual(["Green Thai curry"]);
    expect(titles(await discover(viewer, "?q=gree%20cur"))).toEqual([]);
  });

  it("ignores case and diacritics", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Käsespätzle", { language: "de", ingredientCategories: ingredients("Emmentaler Käse") });
    for (const q of ["Käse", "kase", "KÄSESPÄTZLE", "kasespatzle"]) {
      expect(titles(await discover(viewer, `?q=${encodeURIComponent(q)}`))).toEqual(["Käsespätzle"]);
    }
  });

  it("follows edits and deletes", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Pancakes", { ingredientCategories: ingredients("Flour") });
    await updateRecipe(app, anna, recipe, { title: "Waffles", ingredientCategories: [{ name: "", ingredients: [{ id: "i0", name: "Buttermilk", amount: 1, unit: "l" }] }] });
    expect(titles(await discover(viewer, "?q=pancakes"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=flour"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=waffles"))).toEqual(["Waffles"]);
    expect(titles(await discover(viewer, "?q=buttermilk"))).toEqual(["Waffles"]);
    expect((await call(app, anna, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(titles(await discover(viewer, "?q=waffles"))).toEqual([]);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM recipe_search").get()).toEqual({ n: 0 });
  });

  it("treats an emoji or symbol-only search like no search, without an error", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Soup");
    for (const q of ["🍲", "…", "€€"]) {
      const response = await call(app, viewer, `/discover?q=${encodeURIComponent(q)}`);
      expect(response.status).toBe(200);
      expect(titles(await jsonOf(response))).toEqual(["Soup"]);
    }
  });

  it("works in the own library, private and household recipes and saved ones included, without stubs", async () => {
    const { anna, leo } = await setup();
    await createRecipe(app, anna, { title: "Secret soup", visibility: "private" });
    await createRecipe(app, anna, { title: "Family soup", visibility: "household" });
    await createRecipe(app, anna, { title: "Bread", visibility: "private" });
    const saved = await createPublicRecipe(app, leo, "Leo's soup");
    const gone = await createPublicRecipe(app, leo, "Lost soup");
    await call(app, anna, `/recipes/${saved.id}/save`, { method: "PUT" });
    await call(app, anna, `/recipes/${gone.id}/save`, { method: "PUT" });
    await call(app, leo, `/recipes/${gone.id}`, { method: "DELETE" });
    const library = async (query: string) => (await jsonOf(await call(app, anna, `/recipes${query}`))) as Page<RecipeSummary>;
    expect(titles(await library("?scope=all&q=soup")).toSorted()).toEqual(["Family soup", "Leo's soup", "Secret soup"]);
    expect(titles(await library("?scope=all&q=soup&sort=relevance")).toSorted()).toEqual(["Family soup", "Leo's soup", "Secret soup"]);
    expect(titles(await library("?scope=mine&q=soup")).toSorted()).toEqual(["Family soup", "Secret soup"]);
    // Without a search the stub of the deleted saved recipe is listed
    expect(titles(await library("?scope=all"))).toContain("Lost soup");
  });

  it("takes any input safely", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Soup");
    for (const q of ["\"", "soup OR", "*", "NEAR(", "a AND", "title:soup", "'; drop table recipes; --"]) {
      expect((await call(app, viewer, `/discover?q=${encodeURIComponent(q)}`)).status).toBe(200);
    }
    expect(titles(await discover(viewer, "?q=%20%20"))).toEqual(["Soup"]);
  });

  it("sorts by relevance, newest and rating", async () => {
    const { anna, leo } = await setup();
    const weak = await createPublicRecipe(app, anna, "Dinner", { description: "with a little soup" });
    const strong = await createPublicRecipe(app, anna, "Soup soup soup", { description: "soup" });
    test.ctx.db.update(recipes).set({ createdAt: new Date(Date.now() - 100_000) }).where(eq(recipes.id, strong.id)).run();
    await call(app, leo, `/recipes/${weak.id}/rating`, { method: "PUT", body: { stars: 5 } });
    expect(titles(await discover(leo, "?q=soup&sort=relevance"))[0]).toBe("Soup soup soup");
    expect(titles(await discover(leo, "?q=soup&sort=newest"))).toEqual(["Dinner", "Soup soup soup"]);
    expect(titles(await discover(leo, "?q=soup&sort=rating"))).toEqual(["Dinner", "Soup soup soup"]);
    // Without a search, relevance is just newest
    expect(titles(await discover(leo, "?sort=relevance"))).toEqual(["Dinner", "Soup soup soup"]);
  });

  it("ranks by relevance across pages, ties newest first, the same as ranking each recipe on its own", async () => {
    const { anna, leo } = await setup();
    // Equal texts tie on bm25; their dates then tie too for "soup soup" (index 1 and 4), leaving the id
    const texts = ["soup", "soup soup", "soup soup soup", "Dinner", "soup soup", "soup"];
    const created: Recipe[] = [];
    for (const text of texts) {
      created.push(await createPublicRecipe(app, anna, text, { description: text === "Dinner" ? "a hearty soup for cold days" : "" }));
    }
    await createPublicRecipe(app, anna, "Bread");
    created.forEach((recipe, index) => {
      test.ctx.db.update(recipes).set({ createdAt: new Date(Date.UTC(2026, 0, 1 + (index % 3))) }).where(eq(recipes.id, recipe.id)).run();
    });
    // The per-recipe bm25 lookup the joined ranking replaced
    const expected = (
      test.ctx.db.$client
        .query(
          `select id from recipes where id in (select recipe_id from recipe_search where recipe_search match '"soup"*')
           order by (select bm25(recipe_search, 0, 1, 1, 1, 0.1) from recipe_search where recipe_search match '"soup"*' and recipe_search.recipe_id = recipes.id), created_at desc, id`
        )
        .all() as { id: string }[]
    ).map((row) => row.id);
    expect(expected).toHaveLength(6);
    const ids: string[] = [];
    for (let page = 1; page <= 3; page++) {
      ids.push(...(await discover(leo, `?q=soup&sort=relevance&pageSize=2&page=${page}`)).items.map((item) => item.id));
    }
    expect(ids).toEqual(expected);
    expect(ids[0]).toBe(created[2].id);
    // Equal rank: the newer "soup" first
    expect(ids.indexOf(created[5].id)).toBeLessThan(ids.indexOf(created[0].id));
  });

  it("returns no markup of its own: titles come back as stored", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "<b>Bold</b> soup");
    expect(titles(await discover(viewer, "?q=bold"))).toEqual(["<b>Bold</b> soup"]);
  });
});

describe("the time and difficulty filters", () => {
  it("take less than the time in total, and leave out recipes without one", async () => {
    const { anna, leo } = await setup();
    await createPublicRecipe(app, anna, "Toast", { prepTime: 300, cookingTime: 300 });
    await createPublicRecipe(app, anna, "Omelette", { prepTime: 600, cookingTime: 1200 });
    await createPublicRecipe(app, anna, "Unknown");
    expect(titles(await discover(leo, "?totalTimeUnder=1800"))).toEqual(["Toast"]);
    expect(titles(await discover(leo, "?totalTimeUnder=3600&sort=totalTime"))).toEqual(["Toast", "Omelette"]);
    expect((await call(app, leo, "/discover?totalTimeUnder=soon")).status).toBe(400);
  });

  it("know three levels of difficulty, and leave out recipes without one", async () => {
    const { anna, leo } = await setup();
    for (const difficulty of [0, 1, 2, 3, 4, 5]) await createPublicRecipe(app, anna, `Level ${difficulty}`, { difficulty });
    const level = async (name: string) => titles(await discover(leo, `?difficulty=${name}&sort=title`));
    expect(await level("easy")).toEqual(["Level 1", "Level 2"]);
    expect(await level("medium")).toEqual(["Level 3"]);
    expect(await level("hard")).toEqual(["Level 4", "Level 5"]);
    expect((await call(app, leo, "/discover?difficulty=3")).status).toBe(400);
  });
});

describe("searching by category", () => {
  const addCategory = (name: string) => test.ctx.db.insert(categories).values({ name, icon: "pot" }).returning().get().id;

  it("finds a recipe by its category, together with other words, and default ones in any language", async () => {
    const { anna, leo } = await setup();
    const brunch = addCategory("Sunday Brunch");
    const dinner = test.ctx.db.select().from(categories).where(eq(categories.name, "Dinner")).get()!.id;
    await createPublicRecipe(app, anna, "Eggs", { categoryIds: [brunch] });
    await createPublicRecipe(app, anna, "Waffles", { categoryIds: [brunch, dinner] });
    expect(titles(await discover(leo, "?q=brun")).toSorted()).toEqual(["Eggs", "Waffles"]);
    expect(titles(await discover(leo, "?q=brunch%20eggs"))).toEqual(["Eggs"]);
    expect(titles(await discover(leo, "?q=abendessen"))).toEqual(["Waffles"]);
    expect(titles(await discover(leo, "?q=mittagessen"))).toEqual([]);
  });

  it("puts a title with the word before recipes that only have the category", async () => {
    const { anna, leo } = await setup();
    const dinner = test.ctx.db.select().from(categories).where(eq(categories.name, "Dinner")).get()!.id;
    await createPublicRecipe(app, anna, "Dinner rolls", { description: "Soft and buttery, baked in one large tray, for a long table on a cold evening" });
    for (const title of ["Pho", "Stew", "Curry"]) await createPublicRecipe(app, anna, title, { categoryIds: [dinner] });
    for (let index = 0; index < 8; index++) await createPublicRecipe(app, anna, `Bread ${index}`);
    const found = titles(await discover(leo, "?q=dinner"));
    expect(found).toHaveLength(4);
    expect(found[0]).toBe("Dinner rolls");
  });

  it("follows the categories of a recipe and the names of categories", async () => {
    const { anna, leo } = await setup();
    const brunch = addCategory("Brunch");
    const picnic = addCategory("Picnic");
    const eggs = await createPublicRecipe(app, anna, "Eggs", { categoryIds: [brunch] });
    const salad = await createPublicRecipe(app, anna, "Salad");
    test.ctx.db.insert(recipeCategories).values({ recipeId: salad.id, categoryId: picnic }).run();
    expect(titles(await discover(leo, "?q=picnic"))).toEqual(["Salad"]);
    await updateRecipe(app, anna, eggs, { title: "Boiled eggs" });
    expect(titles(await discover(leo, "?q=brunch"))).toEqual(["Boiled eggs"]);
    test.ctx.db.update(categories).set({ name: "Late breakfast" }).where(eq(categories.id, brunch)).run();
    expect(titles(await discover(leo, "?q=brunch"))).toEqual([]);
    expect(titles(await discover(leo, "?q=late"))).toEqual(["Boiled eggs"]);
    test.ctx.db.delete(categories).where(eq(categories.id, brunch)).run();
    expect(titles(await discover(leo, "?q=late"))).toEqual([]);
    expect(titles(await discover(leo, "?q=boiled"))).toEqual(["Boiled eggs"]);
  });
});

describe("index sync", () => {
  it("follows create, update and delete", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Soup", { ingredientCategories: ingredients("Carrot") });
    expect(titles(await discover(viewer, "?q=carrot"))).toEqual(["Soup"]);
    await updateRecipe(app, anna, recipe, { title: "Stew", ingredientCategories: [{ name: "", ingredients: [{ id: "i0", name: "Potato", amount: 1, unit: "kg" }] }] });
    expect(titles(await discover(viewer, "?q=carrot"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=soup"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=stew"))).toEqual(["Stew"]);
    expect(titles(await discover(viewer, "?q=potato"))).toEqual(["Stew"]);
    expect((await call(app, anna, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(titles(await discover(viewer, "?q=stew"))).toEqual([]);
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 0 });
  });

  it("keeps one entry per recipe through repeated updates", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Soup");
    await updateRecipe(app, anna, recipe, { note: "a" });
    await updateRecipe(app, anna, recipe, { description: "thick" });
    await updateRecipe(app, anna, recipe, { description: "thin" });
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 1 });
    expect(titles(await discover(viewer, "?q=thick"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=thin"))).toEqual(["Soup"]);
  });

  it("follows visibility changes", async () => {
    const { anna, leo } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Soup");
    await updateRecipe(app, anna, recipe, { visibility: "private" });
    expect(titles(await discover(leo, "?q=soup"))).toEqual([]);
    await updateRecipe(app, anna, recipe, { visibility: "public" });
    expect(titles(await discover(leo, "?q=soup"))).toEqual(["Soup"]);
  });

  it("indexes copies", async () => {
    const { anna, leo } = await setup();
    const recipe = await createPublicRecipe(app, anna, "Soup");
    expect((await call(app, leo, `/recipes/${recipe.id}/copy`, { method: "POST" })).status).toBe(201);
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 2 });
  });

  it("is built from existing recipes by the migration", async () => {
    const { anna, leo: viewer } = await setup();
    await createPublicRecipe(app, anna, "Leek soup", { ingredientCategories: ingredients("Leek") });
    const { $client } = test.ctx.db;
    $client.exec("delete from recipe_search; delete from recipe_search_rows");
    const migration = readFileSync(join(migrationsFolder, "0043_search_rows.sql"), "utf8");
    const backfill = migration.split("--> statement-breakpoint").filter((statement) => statement.trim().startsWith("INSERT INTO `recipe_search"));
    expect(backfill).toHaveLength(2);
    backfill.forEach((statement) => $client.exec(statement));
    expect($client.query("select count(*) as n from recipe_search where recipe_search match 'leek'").get()).toEqual({ n: 1 });
    expect(titles(await discover(viewer, "?q=leek"))).toEqual(["Leek soup"]);
  });

  it("knows the row of each recipe, so a change or a delete does not read the whole index", async () => {
    const { anna, leo: viewer } = await setup();
    const soup = await createPublicRecipe(app, anna, "Soup");
    const bread = await createPublicRecipe(app, anna, "Bread");
    const { $client } = test.ctx.db;
    const rows = () => $client.query("select m.recipe_id as known, s.recipe_id as indexed from recipe_search_rows m left join recipe_search s on s.rowid = m.search_rowid order by m.recipe_id").all();
    const pairs = (ids: string[]) => ids.toSorted().map((id) => ({ known: id, indexed: id }));
    expect(rows()).toEqual(pairs([soup.id, bread.id]));
    await updateRecipe(app, anna, soup, { title: "Stew" });
    expect(rows()).toEqual(pairs([soup.id, bread.id]));
    expect((await call(app, anna, `/recipes/${bread.id}`, { method: "DELETE" })).status).toBe(204);
    expect(rows()).toEqual(pairs([soup.id]));
    // A row number that became free is given to the next recipe without mixing the two up
    const cake = await createPublicRecipe(app, anna, "Cake");
    expect(rows()).toEqual(pairs([soup.id, cake.id]));
    expect(titles(await discover(viewer, "?q=cake"))).toEqual(["Cake"]);
    expect(titles(await discover(viewer, "?q=bread"))).toEqual([]);
    const triggers = $client.query("select sql from sqlite_master where type = 'trigger' and name in ('recipes_search_update', 'recipes_search_delete')").all() as { sql: string }[];
    expect(triggers).toHaveLength(2);
    for (const { sql } of triggers) {
      expect(sql).not.toContain("`recipe_search` WHERE recipe_id");
    }
    const plan = $client.query("explain query plan delete from recipe_search where rowid = (select search_rowid from recipe_search_rows where recipe_id = ?)").all(soup.id) as { detail: string }[];
    // "0:=" is a look-up by row number; a read of the whole index shows as "0:" alone
    expect(plan.map((step) => step.detail)).toContain("SCAN recipe_search VIRTUAL TABLE INDEX 0:=");
  });
});

describe("search in your own lists", () => {
  it("narrows scope=mine and scope=all by q and language", async () => {
    const { anna, leo } = await setup();
    await createRecipe(app, anna, { title: "Private soup", visibility: "private" });
    await createRecipe(app, anna, { title: "Salad", visibility: "private" });
    const other = await createPublicRecipe(app, leo, "Leo soup");
    await call(app, anna, `/recipes/${other.id}/save`, { method: "PUT" });
    const mine = (await jsonOf(await call(app, anna, "/recipes?q=soup"))) as Page<RecipeSummary>;
    expect(titles(mine)).toEqual(["Private soup"]);
    const all = (await jsonOf(await call(app, anna, "/recipes?scope=all&q=soup&sort=title"))) as Page<RecipeSummary>;
    expect(titles(all)).toEqual(["Leo soup", "Private soup"]);
    expect(titles((await jsonOf(await call(app, anna, "/recipes?language=de"))) as Page<RecipeSummary>)).toEqual([]);
  });
});

import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeSummary } from "@risu/shared/recipe";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { migrationsFolder } from "../db/migrate";
import { recipes, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { updateSettings } from "../lib/instance/settings";
import { matchQueryOf } from "../lib/recipes/search";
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

const call = (user: TestUser | undefined, path: string, method = "GET", body?: unknown) => request(app, `/api/v1${path}`, { method, body, cookie: user?.cookie });

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const anna = await createTestUser(test.ctx);
  const leo = await createTestUser(test.ctx);
  return { admin, anna, leo };
}

type Extra = { description?: string; ingredients?: string[]; steps?: string[]; language?: string };

async function createRecipe(user: TestUser, title: string, visibility = "public", extra: Extra = {}): Promise<Recipe> {
  const response = await call(user, "/recipes", "POST", {
    title,
    description: extra.description ?? "",
    language: extra.language ?? "en",
    visibility,
    amountsTo: { amount: 2, unit: "servings" },
    ingredientCategories: [{ name: "", ingredients: (extra.ingredients ?? ["Water"]).map((name, index) => ({ id: `i${index}`, name, amount: 1, unit: "l" })) }],
    stepCategories: [{ name: "", steps: (extra.steps ?? ["Boil"]).map((text, index) => ({ id: `s${index}`, text })) }],
  });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

async function update(user: TestUser, recipe: Recipe, changes: Record<string, unknown>) {
  const { community: _community, ...input } = (await jsonOf(await call(user, `/recipes/${recipe.id}`))) as Recipe;
  expect((await call(user, `/recipes/${recipe.id}`, "PUT", { ...input, ...changes })).status).toBe(200);
}

const discover = async (user: TestUser | undefined, query = "") => (await jsonOf(await call(user, `/discover${query}`))) as Page<RecipeSummary>;
const titles = (page: Page<RecipeSummary>) => page.items.map((item) => item.title);

describe("matchQueryOf", () => {
  it("quotes every word and makes the last a prefix", () => {
    expect(matchQueryOf("green thai cur")).toBe("\"green\" \"thai\" \"cur\"*");
  });

  it("drops operators and quotes", () => {
    expect(matchQueryOf("soup\" OR * NEAR(a b) -x")).toBe("\"soup\" \"OR\" \"NEAR\" \"a\" \"b\" \"x\"*");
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
    await createRecipe(anna, "Anna public");
    await createRecipe(anna, "Anna private", "private");
    await createRecipe(anna, "Anna household", "household");
    await createRecipe(leo, "Leo public");
    expect(titles(await discover(anna))).toEqual(["Leo public"]);
    expect(titles(await discover(leo))).toEqual(["Anna public"]);
    expect(titles(await discover(admin)).sort()).toEqual(["Anna public", "Leo public"]);
  });

  it("adds the household recipes of the viewer's household, for its members only", async () => {
    const { anna, leo } = await setup();
    const mia = await createTestUser(test.ctx);
    await call(anna, "/household", "POST", { name: "Home" });
    const invite = (await jsonOf(await call(anna, "/household/invites", "POST", { userId: leo.id }))).invite;
    await call(leo, `/household/invites/${invite.id}/accept`, "POST", { confirm: true });
    await createRecipe(anna, "Anna public");
    await createRecipe(anna, "Anna private", "private");
    await createRecipe(anna, "Anna household", "household");
    await createRecipe(leo, "Leo household", "household");
    await createRecipe(mia, "Mia household", "household");
    expect(titles(await discover(leo)).sort()).toEqual(["Anna household", "Anna public"]);
    expect(titles(await discover(anna)).sort()).toEqual(["Leo household"]);
    expect(titles(await discover(mia)).sort()).toEqual(["Anna public"]);
    // Search narrows them too; a member's profile still only shows the public ones
    expect(titles(await discover(leo, "?q=household")).sort()).toEqual(["Anna household"]);
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined))).toEqual(["Anna public"]);
    const profile = await jsonOf(await call(leo, `/users/${anna.id}/profile`));
    expect((profile.recipes.items as { title: string }[]).map((item) => item.title)).toEqual(["Anna public"]);
  });

  it("sends summaries with owner, community rating and saved flag", async () => {
    const { anna, leo } = await setup();
    const recipe = await createRecipe(anna, "Soup");
    await call(leo, `/recipes/${recipe.id}/rating`, "PUT", { stars: 4 });
    await call(leo, `/recipes/${recipe.id}/save`, "PUT");
    const [item] = (await discover(leo)).items;
    expect(item).toMatchObject({ title: "Soup", owner: { id: anna.id }, community: { average: 4, count: 1, mine: 4 }, saved: true });
    expect(item).not.toHaveProperty("stepCategories");
  });

  it("gives visitors every public recipe, as the older /recipes?scope=public does, which also keeps a member's own", async () => {
    const { anna, leo } = await setup();
    await createRecipe(anna, "Anna public");
    await createRecipe(anna, "Anna household", "household");
    await createRecipe(leo, "Leo public");
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined)).sort()).toEqual(["Anna public", "Leo public"]);
    expect(titles((await jsonOf(await call(undefined, "/recipes?scope=public"))) as Page<RecipeSummary>).sort()).toEqual(["Anna public", "Leo public"]);
    expect(titles((await jsonOf(await call(anna, "/recipes?scope=public"))) as Page<RecipeSummary>).sort()).toEqual(["Anna public", "Leo public"]);
  });

  it("follows the public content switch for visitors", async () => {
    const { anna } = await setup();
    await createRecipe(anna, "Soup");
    expect((await call(undefined, "/discover")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect(titles(await discover(undefined))).toEqual(["Soup"]);
  });

  it("needs an account that is not banned", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(banned, "/discover")).status).toBe(403);
  });

  it("hides recipes of banned owners but keeps those of deleted users", async () => {
    const { anna, leo, admin } = await setup();
    await createRecipe(anna, "Anna soup");
    await createRecipe(leo, "Leo soup");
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
    await createRecipe(anna, "Anna soup");
    await createRecipe(leo, "Leo soup");
    const ban = (banExpires: Date) => test.ctx.db.update(userTable).set({ banned: true, banExpires }).where(eq(userTable.id, anna.id)).run();
    ban(new Date(Date.now() + 60_000));
    expect(titles(await discover(admin))).toEqual(["Leo soup"]);
    ban(new Date(Date.now() - 60_000));
    expect(titles(await discover(admin)).sort()).toEqual(["Anna soup", "Leo soup"]);
  });

  it("hides recipes of banned owners from the public recipe list too", async () => {
    const { anna, leo, admin } = await setup();
    await createRecipe(anna, "Anna soup");
    await createRecipe(leo, "Leo soup");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, anna.id)).run();
    const listed = async () => titles((await jsonOf(await call(admin, "/recipes?scope=public"))) as Page<RecipeSummary>);
    expect(await listed()).toEqual(["Leo soup"]);
    updateSettings(test.ctx, { publicContent: true });
    const forVisitors = (await jsonOf(await call(undefined, "/recipes?scope=public"))) as Page<RecipeSummary>;
    expect(titles(forVisitors)).toEqual(["Leo soup"]);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, anna.id)).run();
    await deleteAccount(test.ctx, anna.id);
    expect((await listed()).sort()).toEqual(["Anna soup", "Leo soup"]);
  });

  it("pages the results", async () => {
    const { anna, leo: viewer } = await setup();
    for (const title of ["A", "B", "C"]) {
      await createRecipe(anna, title);
    }
    const second = await discover(viewer, "?sort=title&pageSize=2&page=2");
    expect(titles(second)).toEqual(["C"]);
    expect(second.total).toBe(3);
  });

  it("puts the best rated first and unrated ones last, or with a search the best match, unless a sort is asked for", async () => {
    const { admin, anna, leo } = await setup();
    const good = await createRecipe(anna, "Good soup");
    await createRecipe(anna, "Bread", "public", { ingredients: ["Soup powder"] });
    const best = await createRecipe(anna, "Best cake");
    await createRecipe(anna, "Newest cake");
    await call(leo, `/recipes/${good.id}/rating`, "PUT", { stars: 3 });
    await call(leo, `/recipes/${best.id}/rating`, "PUT", { stars: 5 });
    expect(titles(await discover(admin)).slice(0, 2)).toEqual(["Best cake", "Good soup"]);
    expect(titles(await discover(admin, "?sort=newest"))).not.toEqual(titles(await discover(admin)));
    expect(titles(await discover(admin, "?q=soup"))).toEqual(titles(await discover(admin, "?q=soup&sort=relevance")));
    expect(titles(await discover(admin, "?q=cake&sort=rating"))).toEqual(["Best cake", "Newest cake"]);
  });

  it("filters by language and category", async () => {
    const { admin, anna, leo: viewer } = await setup();
    await createRecipe(anna, "Soup");
    await createRecipe(anna, "Suppe", "public", { language: "de" });
    expect(titles(await discover(viewer, "?language=de"))).toEqual(["Suppe"]);
    expect(titles(await discover(viewer, "?language=en"))).toEqual(["Soup"]);
    expect((await call(anna, "/discover?language=!!")).status).toBe(400);
    const category = (await jsonOf(await call(admin, "/admin/categories", "POST", { name: "Test dish" }))) as { id: string };
    expect(category).toMatchObject({ name: "Test dish" });
    const [recipe] = (await discover(viewer, "?sort=title")).items;
    await update(anna, recipe as unknown as Recipe, { categoryIds: [category.id] });
    expect(titles(await discover(viewer, `?category=${category.id}`))).toEqual([recipe.title]);
  });
});

describe("search", () => {
  it("matches title, description and ingredient names, not step text", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Pancakes");
    await createRecipe(anna, "Plain", "public", { description: "Sweet breakfast" });
    await createRecipe(anna, "Salad", "public", { ingredients: ["Cucumber", "Feta cheese"] });
    await createRecipe(anna, "Toast", "public", { steps: ["Grill the halloumi"] });
    expect(titles(await discover(viewer, "?q=pancakes"))).toEqual(["Pancakes"]);
    expect(titles(await discover(viewer, "?q=breakfast"))).toEqual(["Plain"]);
    expect(titles(await discover(viewer, "?q=feta"))).toEqual(["Salad"]);
    expect(titles(await discover(viewer, "?q=halloumi"))).toEqual([]);
  });

  it("matches the beginning of the last word and every other word fully", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Green Thai curry");
    await createRecipe(anna, "Green beans");
    expect(titles(await discover(viewer, "?q=gre"))).toHaveLength(2);
    expect(titles(await discover(viewer, "?q=green%20cur"))).toEqual(["Green Thai curry"]);
    expect(titles(await discover(viewer, "?q=gree%20cur"))).toEqual([]);
  });

  it("ignores case and diacritics", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Käsespätzle", "public", { language: "de", ingredients: ["Emmentaler Käse"] });
    for (const q of ["Käse", "kase", "KÄSESPÄTZLE", "kasespatzle"]) {
      expect(titles(await discover(viewer, `?q=${encodeURIComponent(q)}`))).toEqual(["Käsespätzle"]);
    }
  });

  it("follows edits and deletes", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createRecipe(anna, "Pancakes", "public", { ingredients: ["Flour"] });
    await update(anna, recipe, { title: "Waffles", ingredientCategories: [{ name: "", ingredients: [{ id: "i0", name: "Buttermilk", amount: 1, unit: "l" }] }] });
    expect(titles(await discover(viewer, "?q=pancakes"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=flour"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=waffles"))).toEqual(["Waffles"]);
    expect(titles(await discover(viewer, "?q=buttermilk"))).toEqual(["Waffles"]);
    expect((await call(anna, `/recipes/${recipe.id}`, "DELETE")).status).toBe(204);
    expect(titles(await discover(viewer, "?q=waffles"))).toEqual([]);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM recipe_search").get()).toEqual({ n: 0 });
  });

  it("treats an emoji or symbol-only search like no search, without an error", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Soup");
    for (const q of ["🍲", "…", "€€"]) {
      const response = await call(viewer, `/discover?q=${encodeURIComponent(q)}`);
      expect(response.status).toBe(200);
      expect(titles(await jsonOf(response))).toEqual(["Soup"]);
    }
  });

  it("works in the own library, private and household recipes and saved ones included, without stubs", async () => {
    const { anna, leo } = await setup();
    await createRecipe(anna, "Secret soup", "private");
    await createRecipe(anna, "Family soup", "household");
    await createRecipe(anna, "Bread", "private");
    const saved = await createRecipe(leo, "Leo's soup");
    const gone = await createRecipe(leo, "Lost soup");
    await call(anna, `/recipes/${saved.id}/save`, "PUT");
    await call(anna, `/recipes/${gone.id}/save`, "PUT");
    await call(leo, `/recipes/${gone.id}`, "DELETE");
    const library = async (query: string) => (await jsonOf(await call(anna, `/recipes${query}`))) as Page<RecipeSummary>;
    expect(titles(await library("?scope=all&q=soup")).toSorted()).toEqual(["Family soup", "Leo's soup", "Secret soup"]);
    expect(titles(await library("?scope=all&q=soup&sort=relevance")).toSorted()).toEqual(["Family soup", "Leo's soup", "Secret soup"]);
    expect(titles(await library("?scope=mine&q=soup")).toSorted()).toEqual(["Family soup", "Secret soup"]);
    // Without a search the stub of the deleted saved recipe is listed
    expect(titles(await library("?scope=all"))).toContain("Lost soup");
  });

  it("takes any input safely", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Soup");
    for (const q of ["\"", "soup OR", "*", "NEAR(", "a AND", "title:soup", "'; drop table recipes; --"]) {
      expect((await call(viewer, `/discover?q=${encodeURIComponent(q)}`)).status).toBe(200);
    }
    expect(titles(await discover(viewer, "?q=%20%20"))).toEqual(["Soup"]);
  });

  it("sorts by relevance, newest and rating", async () => {
    const { anna, leo } = await setup();
    const weak = await createRecipe(anna, "Dinner", "public", { description: "with a little soup" });
    const strong = await createRecipe(anna, "Soup soup soup", "public", { description: "soup" });
    test.ctx.db.update(recipes).set({ createdAt: new Date(Date.now() - 100_000) }).where(eq(recipes.id, strong.id)).run();
    await call(leo, `/recipes/${weak.id}/rating`, "PUT", { stars: 5 });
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
      created.push(await createRecipe(anna, text, "public", { description: text === "Dinner" ? "a hearty soup for cold days" : "" }));
    }
    await createRecipe(anna, "Bread", "public");
    created.forEach((recipe, index) => {
      test.ctx.db.update(recipes).set({ createdAt: new Date(Date.UTC(2026, 0, 1 + (index % 3))) }).where(eq(recipes.id, recipe.id)).run();
    });
    // The per-recipe bm25 lookup the joined ranking replaced
    const expected = (
      test.ctx.db.$client
        .query(
          `select id from recipes where id in (select recipe_id from recipe_search where recipe_search match '"soup"*')
           order by (select bm25(recipe_search) from recipe_search where recipe_search match '"soup"*' and recipe_search.recipe_id = recipes.id), created_at desc, id`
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
    await createRecipe(anna, "<b>Bold</b> soup");
    expect(titles(await discover(viewer, "?q=bold"))).toEqual(["<b>Bold</b> soup"]);
  });
});

describe("index sync", () => {
  it("follows create, update and delete", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createRecipe(anna, "Soup", "public", { ingredients: ["Carrot"] });
    expect(titles(await discover(viewer, "?q=carrot"))).toEqual(["Soup"]);
    await update(anna, recipe, { title: "Stew", ingredientCategories: [{ name: "", ingredients: [{ id: "i0", name: "Potato", amount: 1, unit: "kg" }] }] });
    expect(titles(await discover(viewer, "?q=carrot"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=soup"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=stew"))).toEqual(["Stew"]);
    expect(titles(await discover(viewer, "?q=potato"))).toEqual(["Stew"]);
    expect((await call(anna, `/recipes/${recipe.id}`, "DELETE")).status).toBe(204);
    expect(titles(await discover(viewer, "?q=stew"))).toEqual([]);
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 0 });
  });

  it("keeps one entry per recipe through repeated updates", async () => {
    const { anna, leo: viewer } = await setup();
    const recipe = await createRecipe(anna, "Soup");
    await update(anna, recipe, { note: "a" });
    await update(anna, recipe, { description: "thick" });
    await update(anna, recipe, { description: "thin" });
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 1 });
    expect(titles(await discover(viewer, "?q=thick"))).toEqual([]);
    expect(titles(await discover(viewer, "?q=thin"))).toEqual(["Soup"]);
  });

  it("follows visibility changes", async () => {
    const { anna, leo } = await setup();
    const recipe = await createRecipe(anna, "Soup");
    await update(anna, recipe, { visibility: "private" });
    expect(titles(await discover(leo, "?q=soup"))).toEqual([]);
    await update(anna, recipe, { visibility: "public" });
    expect(titles(await discover(leo, "?q=soup"))).toEqual(["Soup"]);
  });

  it("indexes copies", async () => {
    const { anna, leo } = await setup();
    const recipe = await createRecipe(anna, "Soup");
    expect((await call(leo, `/recipes/${recipe.id}/copy`, "POST")).status).toBe(201);
    expect(test.ctx.db.$client.query("select count(*) as n from recipe_search").get()).toEqual({ n: 2 });
  });

  it("is built from existing recipes by the migration", async () => {
    const { anna, leo: viewer } = await setup();
    await createRecipe(anna, "Leek soup", "public", { ingredients: ["Leek"] });
    const { $client } = test.ctx.db;
    $client.exec("delete from recipe_search");
    const migration = readFileSync(join(migrationsFolder, "0012_recipe_search.sql"), "utf8");
    const backfill = migration.split("--> statement-breakpoint").find((statement) => statement.trim().startsWith("INSERT INTO `recipe_search`"))!;
    $client.exec(backfill);
    expect($client.query("select count(*) as n from recipe_search where recipe_search match 'leek'").get()).toEqual({ n: 1 });
    expect(titles(await discover(viewer, "?q=leek"))).toEqual(["Leek soup"]);
  });
});

describe("search in your own lists", () => {
  it("narrows scope=mine and scope=all by q and language", async () => {
    const { anna, leo } = await setup();
    await createRecipe(anna, "Private soup", "private");
    await createRecipe(anna, "Salad", "private");
    const other = await createRecipe(leo, "Leo soup");
    await call(anna, `/recipes/${other.id}/save`, "PUT");
    const mine = (await jsonOf(await call(anna, "/recipes?q=soup"))) as Page<RecipeSummary>;
    expect(titles(mine)).toEqual(["Private soup"]);
    const all = (await jsonOf(await call(anna, "/recipes?scope=all&q=soup&sort=title"))) as Page<RecipeSummary>;
    expect(titles(all)).toEqual(["Leo soup", "Private soup"]);
    expect(titles((await jsonOf(await call(anna, "/recipes?language=de"))) as Page<RecipeSummary>)).toEqual([]);
  });
});

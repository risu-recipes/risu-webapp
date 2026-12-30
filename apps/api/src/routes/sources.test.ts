import type { CommunityRecipe, CommunityRecipeSummary, DiscoverRecipe } from "@risu/shared/community";
import type { Page } from "@risu/shared/page";
import type { Recipe } from "@risu/shared/recipe";
import type { AdminSource } from "@risu/shared/source";
import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { SourceServiceDeps } from "../lib/sources/service";
import type { TestUser } from "../test/authHelpers";
import type { TestContext } from "../test/createTestContext";
import type { SourceNetwork } from "../test/sourceHelpers";
import { theMealDbKey } from "@risu/shared/source";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { peers, recipeSources, sourceRecipes } from "../db/schema";
import { settlePeers } from "../lib/communities/communities";
import { unmatchedFoodNames } from "../lib/foods/unmatched";
import { call, createPublicRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { photoWithGps } from "../test/images";
import { createSourceNetwork, mealOf } from "../test/sourceHelpers";

const hourMs = 60 * 60 * 1000;
const file = "https://kitchen.example.org/risu-recipes.json";
const soup = { id: "soup", title: "Soup", language: "de", prepTime: 600, amountsTo: { amount: 4, unit: "" } };

let now: number;
let network: SourceNetwork;
let test: TestContext;
let app: Hono<AppEnv>;
let admin: TestUser;
let anna: TestUser;

async function start(env: Record<string, string> = {}, deps: SourceServiceDeps = {}): Promise<void> {
  test = createTestContext(env, {}, {}, { ...network.deps, now: () => new Date(now), ...deps });
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx);
  anna = await createTestUser(test.ctx, { email: "anna@example.org" });
}

beforeEach(async () => {
  now = Date.parse("2026-12-30T10:00:00Z");
  network = createSourceNetwork();
  await start();
});

afterEach(() => test.cleanup());

const asAdmin = (path = "", options: { method?: string; body?: unknown } = {}) => call(app, admin, `/admin/sources${path}`, options);
const addMealDb = async (): Promise<AdminSource> => jsonOf(await asAdmin("", { body: { kind: "themealdb", apiKey: "goodkey" } }));
const discover = async (query: string, user: TestUser | null = anna): Promise<Page<DiscoverRecipe>> => jsonOf(await call(app, user ?? undefined, `/discover?${query}`));
const titles = async (query: string) => (await discover(query)).items.map(({ title }) => title).toSorted();
const mealDb = `/sources/${theMealDbKey}/recipes`;
const mealDbSource = async (): Promise<AdminSource> => jsonOf(await asAdmin(`/${theMealDbKey}`));

describe("recipe sources of an admin", () => {
  it("adds TheMealDB with its recipes and never gives the key away", async () => {
    const response = await asAdmin("", { body: { kind: "themealdb", apiKey: "goodkey" } });
    expect(response.status).toBe(201);
    const text = await response.text();
    expect(text).not.toContain("goodkey");
    expect(JSON.parse(text)).toEqual({ key: theMealDbKey, name: "TheMealDB", kind: "themealdb", address: null, isShown: true, hasApiKey: true, recipeCount: 2, languages: ["en"], unmatchedCount: 0, updatedAt: "2026-12-30T10:00:00.000Z", isUpdating: false, problem: null });
    expect(test.ctx.db.select().from(recipeSources).get()!.apiKeyCipher).not.toContain("goodkey");
    expect(JSON.stringify(test.logs)).not.toContain("goodkey");
  });

  it("adds nothing when the key is refused, and nothing twice", async () => {
    expect(await jsonOf(await asAdmin("", { body: { kind: "themealdb", apiKey: "wrong" } }))).toMatchObject({ error: "source_key_refused" });
    expect(await jsonOf(await asAdmin())).toEqual({ items: [] });
    await addMealDb();
    expect(await jsonOf(await asAdmin("", { body: { kind: "themealdb", apiKey: "goodkey" } }))).toMatchObject({ error: "source_exists" });
  });

  it("shows what an address offers before adding it", async () => {
    network.offerList(file, [soup]);
    const address = "https://kitchen.example.org";
    expect(await jsonOf(await asAdmin("/preview", { body: { address } }))).toEqual({ name: "Risu Kitchen", recipeCount: 1, languages: ["de"], hasTimes: true, hasServings: true });
    expect(await jsonOf(await asAdmin())).toEqual({ items: [] });
    expect(await jsonOf(await asAdmin("", { body: { kind: "address", address } }))).toMatchObject({ name: "Risu Kitchen", kind: "address", address, hasApiKey: false, recipeCount: 1 });
    // The same list under its full address
    expect((await asAdmin("", { body: { kind: "address", address: file } })).status).toBe(409);
  });

  it("refuses addresses in the own network unless allowed", async () => {
    network.offerList("http://nas.lan/risu-recipes.json", [soup]);
    const body = { kind: "address", address: "http://nas.lan" };
    expect((await asAdmin("", { body })).status).toBe(502);
    test.cleanup();
    await start({ RISU_SOURCES_ALLOW_INSECURE_TARGETS: "true" });
    expect((await asAdmin("", { body })).status).toBe(201);
  });

  it("does not wait for a long list forever", async () => {
    test.cleanup();
    const page = (number: number) => `${file}?page=${number}`;
    for (let number = 1; number <= 100; number++) {
      network.offerList(page(number), [{ ...soup, id: `soup${number}` }], { next: page(number + 1) });
    }
    const answered = network.deps.fetch!;
    const slowly: typeof answered = async (...request) => {
      await Bun.sleep(5);
      return answered(...request);
    };
    await start({}, { fetch: slowly, maxReadMs: 20 });
    expect(await jsonOf(await asAdmin("/preview", { body: { address: page(1) } }))).toMatchObject({ error: "source_unreachable" });
    expect(network.requests.length).toBeLessThan(100);
  });

  it("refuses bad input", async () => {
    for (const body of [{ kind: "themealdb", apiKey: "" }, { kind: "themealdb", apiKey: "../1" }, { kind: "address", address: "file:///etc/passwd" }, { kind: "address", address: "https://me:pw@kitchen.example.org" }]) {
      expect((await asAdmin("", { body })).status).toBe(400);
    }
    expect((await asAdmin("/source.unknown")).status).toBe(404);
  });

  it("is for admins only", async () => {
    for (const [path, options] of [["", {}], ["", { body: {} }], ["/preview", { body: {} }], [`/${theMealDbKey}`, { method: "PATCH", body: {} }], [`/${theMealDbKey}`, { method: "DELETE" }]] as const) {
      expect((await call(app, anna, `/admin/sources${path}`, options)).status).toBe(403);
      expect((await call(app, undefined, `/admin/sources${path}`, options)).status).toBe(401);
    }
  });

  it("removes a source with its recipes, while copies stay", async () => {
    await addMealDb();
    const copy: Recipe = await jsonOf(await call(app, anna, `${mealDb}/1/copy`, { method: "POST" }));
    expect((await asAdmin(`/${theMealDbKey}`, { method: "DELETE" })).status).toBe(204);
    expect(test.ctx.db.select().from(peers).all()).toEqual([]);
    expect(test.ctx.db.select().from(sourceRecipes).all()).toEqual([]);
    expect(await jsonOf(await call(app, anna, `/recipes/${copy.id}`))).toMatchObject({ title: "Beef pie", basedOn: { available: false, serverKey: theMealDbKey } });
    // Added again, the copy knows its original
    await addMealDb();
    expect(await jsonOf(await call(app, anna, `${mealDb}/1`))).toMatchObject({ myCopyId: copy.id });
  });
});

describe("updates of a source", () => {
  it("run once a day and take over new, changed and gone recipes", async () => {
    await addMealDb();
    network.meals.list = [mealOf("1", "Beef pie", { strMeasure1: "700g" }), mealOf("3", "Goulash")];
    const asked = network.requests.length;
    now += 23 * hourMs;
    await test.ctx.sources.checkAll();
    expect(network.requests).toHaveLength(asked);
    now += hourMs;
    await test.ctx.sources.checkAll();
    expect(await titles("from=everywhere")).toEqual(["Beef pie", "Goulash"]);
    expect(await jsonOf(await call(app, anna, `${mealDb}/1`))).toMatchObject({ ingredientCategories: [{ ingredients: [{ amount: 700 }, {}] }] });
    expect(await titles("from=everywhere&q=corned")).toEqual([]);
  });

  it("keep the recipes when the source fails or is suddenly empty, and try again after some hours", async () => {
    await addMealDb();
    const list = network.meals.list;
    network.meals.list = [];
    now += 24 * hourMs;
    await test.ctx.sources.checkAll();
    expect(await mealDbSource()).toMatchObject({ problem: "source_unreadable", recipeCount: 2, updatedAt: "2026-12-30T10:00:00.000Z" });
    network.meals.list = list;
    now += 5 * hourMs;
    await test.ctx.sources.checkAll();
    expect(await mealDbSource()).toMatchObject({ problem: "source_unreadable" });
    now += hourMs;
    await test.ctx.sources.checkAll();
    expect(await mealDbSource()).toMatchObject({ problem: null, updatedAt: "2026-12-31T16:00:00.000Z" });
  });

  it("try a new key at once", async () => {
    await addMealDb();
    expect(await jsonOf(await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { apiKey: "" } }))).toMatchObject({ error: "source_key_refused" });
    expect(await jsonOf(await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { apiKey: "wrong" } }))).toMatchObject({ isUpdating: true });
    await test.ctx.sources.updateSoon(theMealDbKey);
    expect(await mealDbSource()).toMatchObject({ problem: "source_key_refused", isUpdating: false, recipeCount: 2 });
  });

  it("try a key entered while the source was off once it is on", async () => {
    await addMealDb();
    await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: false } });
    expect(await jsonOf(await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { apiKey: "wrong" } }))).toMatchObject({ isUpdating: false });
    expect(await jsonOf(await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: true } }))).toMatchObject({ isUpdating: true });
  });

  it("stop while the source is off, and start again with it", async () => {
    await addMealDb();
    await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: false } });
    const asked = network.requests.length;
    now += 48 * hourMs;
    await test.ctx.sources.checkAll();
    expect(network.requests).toHaveLength(asked);
    network.meals.list.push(mealOf("3", "Goulash"));
    await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: true } });
    await test.ctx.sources.updateSoon(theMealDbKey);
    expect(await mealDbSource()).toMatchObject({ recipeCount: 3 });
  });

  it("are not disturbed by the communities", async () => {
    await addMealDb();
    settlePeers(test.ctx);
    expect(await mealDbSource()).toMatchObject({ recipeCount: 2 });
  });
});

describe("recipes of a source", () => {
  beforeEach(async () => {
    await addMealDb();
  });

  it("are in Discover for those signed in, also in the search and by category", async () => {
    await createPublicRecipe(app, admin, "Pho");
    expect(await titles("")).toEqual(["Pho"]);
    expect(await titles("from=everywhere")).toEqual(["Beef pie", "Corned beef", "Pho"]);
    expect(await titles(`from=${theMealDbKey}`)).toEqual(["Beef pie", "Corned beef"]);
    expect(await titles("from=everywhere&q=corned")).toEqual(["Corned beef"]);
    const { items } = await discover(`from=${theMealDbKey}&sort=title`);
    expect(items[0]).toMatchObject({ server: { key: theMealDbKey, name: "TheMealDB" }, ownerName: "TheMealDB", totalTime: 0, coverThumbUrl: expect.stringMatching(new RegExp(`^/api/v1${mealDb}/1/images/cover-thumb\\?v=\\d+$`)) });
    expect((items[0] as CommunityRecipeSummary).otherCategories).toContain("British");
    expect(await jsonOf(await call(app, anna, "/sources"))).toEqual({ items: [{ key: theMealDbKey, name: "TheMealDB" }] });
  });

  it("need no communities", async () => {
    test.cleanup();
    await start({ RISU_COMMUNITIES_ENABLED: "false" });
    await addMealDb();
    expect(await titles("from=everywhere")).toEqual(["Beef pie", "Corned beef"]);
    const copy: Recipe = await jsonOf(await call(app, anna, `${mealDb}/1/copy`, { method: "POST" }));
    expect(copy.basedOn).toMatchObject({ available: true });
  });

  it("are not for visitors", async () => {
    await call(app, admin, "/admin/settings", { method: "PATCH", body: { publicContent: true } });
    expect((await discover("from=everywhere", null)).items).toEqual([]);
    for (const path of ["/sources", `${mealDb}/1`, `${mealDb}/1/images/cover`]) {
      expect((await call(app, undefined, path)).status).toBe(401);
    }
  });

  it("open with food matches, a link back and a warning for the reader", async () => {
    await call(app, anna, "/me/dietary-needs", { method: "PUT", body: { diet: "vegetarian" } });
    const recipe: CommunityRecipe = await jsonOf(await call(app, anna, `${mealDb}/1`));
    expect(recipe).toMatchObject({ title: "Beef pie", server: { key: theMealDbKey, name: "TheMealDB" }, originalUrl: "https://www.themealdb.com/meal/1", myCopyId: null });
    expect(Object.keys(recipe.ingredientFoods)).toContain("i1");
    expect(JSON.stringify(recipe.unsuitable)).toContain("meat");
    expect((await call(app, anna, `${mealDb}/99`)).status).toBe(404);
  });

  it("are gone while the source is off", async () => {
    await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: false } });
    expect(await titles("from=everywhere")).toEqual([]);
    expect(await titles(`from=${theMealDbKey}`)).toEqual([]);
    expect((await call(app, anna, `${mealDb}/1`)).status).toBe(404);
    expect((await call(app, anna, `${mealDb}/1/images/cover`)).status).toBe(404);
    expect(await jsonOf(await call(app, anna, "/sources"))).toEqual({ items: [] });
  });

  it("have pictures through this server, but only real ones", async () => {
    const photo = await photoWithGps();
    network.answer("https://pictures.example.net/1.jpg", () => new Response(photo, { headers: { "content-type": "image/jpeg" } }));
    network.answer("https://pictures.example.net/2.jpg", () => new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }));
    const response = await call(app, anna, `${mealDb}/1/images/cover`);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(photo));
    expect((await call(app, anna, `${mealDb}/2/images/cover`)).status).toBe(404);
    expect((await call(app, anna, `${mealDb}/1/images/steps/constructor`)).status).toBe(404);
  });

  it("become private copies with their picture, and without one when it cannot be read", async () => {
    const photo = await photoWithGps();
    network.answer("https://pictures.example.net/1.jpg", () => new Response(photo, { headers: { "content-type": "image/jpeg" } }));
    const copy: Recipe = await jsonOf(await call(app, anna, `${mealDb}/1/copy`, { method: "POST" }));
    expect(copy).toMatchObject({ title: "Beef pie", visibility: "private", basedOn: { recipeId: "1", serverKey: theMealDbKey, ownerName: "TheMealDB", available: true } });
    expect(copy.hasCover).toBe(true);
    expect(await jsonOf(await call(app, anna, `${mealDb}/2/copy`, { method: "POST" }))).toMatchObject({ title: "Corned beef", hasCover: false });
  });

  it("become copies without a picture that breaks off halfway", async () => {
    const broken = () => new ReadableStream({ pull: (controller) => controller.error(new Error("connection reset")) });
    network.answer("https://pictures.example.net/1.jpg", () => new Response(broken(), { headers: { "content-type": "image/jpeg" } }));
    expect(await jsonOf(await call(app, anna, `${mealDb}/1/copy`, { method: "POST" }))).toMatchObject({ title: "Beef pie", hasCover: false });
  });

  it("add to the names the food list does not know, while shown", async () => {
    network.meals.list.push(mealOf("3", "Odd stew", { strIngredient1: "Zorblax" }));
    await test.ctx.sources.updateSoon(theMealDbKey);
    const names = () => unmatchedFoodNames(test.ctx).items.map(({ name }) => name);
    expect(names()).toEqual(["Zorblax"]);
    expect(await mealDbSource()).toMatchObject({ unmatchedCount: 1 });
    await asAdmin(`/${theMealDbKey}`, { method: "PATCH", body: { isShown: false } });
    expect(names()).toEqual([]);
  });
});

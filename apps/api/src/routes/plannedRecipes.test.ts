import type { CommunityRecipe } from "@risu/shared/community";
import type { ImportRunInput } from "@risu/shared/import";
import type { MealPlanEntry, MealPlanFillResult, MealPlanMatches, MealPlanRule, MealPlanSuggestions, MealPlanView, PlannedRecipeView, PlanToListResult } from "@risu/shared/mealPlan";
import type { CookingHistory, Recipe } from "@risu/shared/recipe";
import type { ShoppingList, ShoppingRemoval } from "@risu/shared/shopping";
import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { TestUser } from "../test/authHelpers";
import type { TestContext } from "../test/createTestContext";
import type { SourceNetwork } from "../test/sourceHelpers";
import { addDays, dateInZone } from "@risu/shared/calendarDate";
import { theMealDbKey } from "@risu/shared/source";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { categories, householdMembers, plannedRecipes, user } from "../db/schema";
import { activeOwnerOf } from "../lib/households/activeOwner";
import { buildUserExport } from "../lib/me/userExport";
import { deleteMealPlansOf } from "../lib/mealPlan/plans";
import { call, createPublicRecipe, createRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
import { photoWithGps } from "../test/images";
import { createSourceNetwork, mealOf } from "../test/sourceHelpers";
import { uploadImport, zipOf } from "../test/zips";

let network: SourceNetwork;
let test: TestContext;
let app: Hono<AppEnv>;
let admin: TestUser;
let anna: TestUser;
let ben: TestUser;
let dinner: string;
let lunch: string;

const monday = "2027-01-04";
const tuesday = "2027-01-05";
const source = `/sources/${theMealDbKey}/recipes`;
const beefPie = { recipeId: "1", serverKey: theMealDbKey };

async function ok<T>(user: TestUser, path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await call(app, user, path, { method, body });
  expect(response.status).toBeLessThan(300);
  return response.status === 204 ? (undefined as T) : jsonOf(response);
}

const plan = (user: TestUser, body: Record<string, unknown> = {}) => ok<MealPlanEntry>(user, "/meal-plan/entries", "POST", { date: monday, slotId: dinner, ...beefPie, ...body });
const week = (user: TestUser) => ok<MealPlanView>(user, `/meal-plan?from=${monday}&to=2027-01-10`);
const copiesIn = () => test.ctx.db.select({ recipeId: plannedRecipes.recipeId }).from(plannedRecipes).all().map(({ recipeId }) => recipeId);
const removeSource = () => ok(admin, `/admin/sources/${theMealDbKey}`, "DELETE");
const addSource = () => ok(admin, "/admin/sources", "POST", { kind: "themealdb", apiKey: "goodkey" });
const clear = async (user: TestUser, { id }: { id: string }) => ok(user, `/meal-plan/entries/${id}`, "DELETE");

beforeEach(async () => {
  network = createSourceNetwork();
  test = createTestContext({}, {}, {}, network.deps);
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { role: "admin" });
  anna = await createTestUser(test.ctx);
  ben = await createTestUser(test.ctx);
  await addSource();
  createHousehold(test.ctx, [anna, ben]);
  const { slots } = (await week(anna)).plan;
  [lunch, dinner] = ["lunch", "dinner"].map((key) => slots.find((slot) => slot.key === key)!.id);
  for (const { id } of (await ok<{ rules: MealPlanRule[] }>(anna, "/meal-plan/rules")).rules) await ok(anna, `/meal-plan/rules/${id}`, "DELETE");
});

afterEach(() => test.cleanup());

describe("planning a recipe of a source", () => {
  it("keeps a copy that belongs to the plan and makes nobody a recipe", async () => {
    const entry = await plan(anna);
    expect(entry).toMatchObject({ title: "Beef pie", recipeId: null, available: true, copy: { recipeId: "1", server: { key: theMealDbKey, name: "TheMealDB" } }, recipe: { title: "Beef pie", servings: 0, hasCover: true, coverThumbUrl: expect.stringContaining(`/api/v1/meal-plan/recipes/`) } });
    expect((await week(ben)).entries).toMatchObject([{ id: entry.id, copy: entry.copy }]);
    expect(await ok<{ total: number }>(anna, "/recipes")).toMatchObject({ total: 0 });
    const opened = await ok<PlannedRecipeView>(ben, `/meal-plan/recipes/${entry.copy!.id}`);
    expect(opened).toMatchObject({ id: "1", title: "Beef pie", server: { name: "TheMealDB" }, isInDiscover: true });
    expect(opened.ingredientCategories[0].ingredients.map(({ name }) => name)).toEqual(["Beef", "Salt"]);
    expect(opened.originalUrl).toBe((await ok<CommunityRecipe>(anna, `${source}/1`)).originalUrl);
  });

  it("takes a serverKey only with a recipe Discover has", async () => {
    const answer = (body: Record<string, unknown>) => call(app, anna, "/meal-plan/entries", { body: { date: monday, slotId: dinner, ...body } });
    expect((await answer({ recipeId: "999", serverKey: theMealDbKey })).status).toBe(404);
    expect((await answer({ recipeId: "1", serverKey: "source.nothing" })).status).toBe(404);
    expect((await answer({ title: "Soup", serverKey: theMealDbKey })).status).toBe(400);
    expect((await answer({ recipeId: "1" })).status).toBe(404);
    await ok(admin, `/admin/sources/${theMealDbKey}`, "PATCH", { isShown: false });
    expect((await answer(beefPie)).status).toBe(404);
  });

  it("holds one copy for all its meals and drops it with the last one", async () => {
    const [first, second] = [await plan(anna), await plan(ben, { date: tuesday })];
    expect(second.copy).toEqual(first.copy);
    await clear(anna, first);
    expect(copiesIn()).toEqual(["1"]);
    await ok(anna, `/meal-plan/entries/${second.id}`, "PATCH", { recipeId: "2", serverKey: theMealDbKey });
    expect(copiesIn()).toEqual(["2"]);
    await ok(anna, `/meal-plan/entries/${second.id}`, "PATCH", { title: "Leftovers" });
    expect(copiesIn()).toEqual([]);
    expect((await week(anna)).entries).toMatchObject([{ title: "Leftovers", copy: null, recipe: null }]);
  });

  it("moves, and swaps places, with its copy", async () => {
    const [pie, corned] = [await plan(anna), await plan(anna, { date: tuesday, recipeId: "2" })];
    await ok(anna, `/meal-plan/entries/${pie.id}`, "PATCH", { date: tuesday });
    expect((await week(anna)).entries.map(({ date, title, copy }) => [date, title, copy?.id])).toEqual([[monday, "Corned beef", corned.copy!.id], [tuesday, "Beef pie", pie.copy!.id]]);
  });

  it("stays readable when the source is removed, for the plan only", async () => {
    const { copy } = await plan(anna);
    await removeSource();
    expect(await ok(ben, `/meal-plan/recipes/${copy!.id}`)).toMatchObject({ title: "Beef pie", server: { name: "TheMealDB" }, isInDiscover: false });
    expect((await call(app, admin, `/meal-plan/recipes/${copy!.id}`)).status).toBe(404);
    expect((await call(app, admin, `/meal-plan/recipes/${copy!.id}/copy`, { method: "POST" })).status).toBe(404);
    expect((await call(app, admin, `/meal-plan/recipes/${copy!.id}/images/cover`)).status).toBe(404);
    expect((await call(app, undefined, `/meal-plan/recipes/${copy!.id}`)).status).toBe(401);
  });

  it("is no longer readable for who left the household, and goes with the plan", async () => {
    const { copy } = await plan(anna);
    test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, ben.id)).run();
    expect((await call(app, ben, `/meal-plan/recipes/${copy!.id}`)).status).toBe(404);
    expect((await call(app, ben, `/meal-plan/recipes/${copy!.id}/copy`, { method: "POST" })).status).toBe(404);
    deleteMealPlansOf(test.ctx.db, activeOwnerOf(test.ctx.db, anna.id));
    expect(copiesIn()).toEqual([]);
  });

  it("can be planned again when its source is gone, but only in that plan", async () => {
    const { copy } = await plan(anna);
    await removeSource();
    expect(await plan(ben, { date: tuesday })).toMatchObject({ title: "Beef pie", copy: { id: copy!.id } });
    const { slots } = (await week(admin)).plan;
    expect((await call(app, admin, "/meal-plan/entries", { method: "POST", body: { date: monday, slotId: slots[0].id, ...beefPie } })).status).toBe(404);
  });

  it("passes on its picture, and saves a private copy with it", async () => {
    const photo = await photoWithGps();
    network.answer("https://pictures.example.net/1.jpg", () => new Response(new Uint8Array(photo), { headers: { "content-type": "image/jpeg" } }));
    const { copy } = await plan(anna);
    await removeSource();
    expect((await call(app, ben, `/meal-plan/recipes/${copy!.id}/images/cover`)).headers.get("content-type")).toBe("image/jpeg");
    expect((await call(app, ben, `/meal-plan/recipes/${copy!.id}/images/steps/nothing`)).status).toBe(404);
    const saved = await ok<Recipe>(ben, `/meal-plan/recipes/${copy!.id}/copy`, "POST");
    expect(saved).toMatchObject({ title: "Beef pie", visibility: "private", hasCover: true, basedOn: expect.anything() });
    expect((await ok<PlannedRecipeView>(ben, `/meal-plan/recipes/${copy!.id}`)).myCopyId).toBe(saved.id);
    expect((await ok<PlannedRecipeView>(anna, `/meal-plan/recipes/${copy!.id}`)).myCopyId).toBeNull();
    expect((await week(ben)).entries[0].copy).toMatchObject({ myCopyId: saved.id });
    expect((await week(anna)).entries[0].copy).toMatchObject({ myCopyId: null });
  });

  it("warns about what does not suit somebody", async () => {
    await ok(ben, "/me/dietary-needs", "PUT", { diet: "vegetarian", avoids: [] });
    expect((await plan(anna)).unsuitableFor).toEqual([{ userId: ben.id, displayName: expect.any(String), contents: ["meat"] }]);
  });
});

describe("shopping, cooking and reading along", () => {
  const toList = (user: TestUser, body: Record<string, unknown> = {}) => ok<PlanToListResult>(user, "/meal-plan/shopping-list", "POST", { from: monday, to: tuesday, ...body });

  it("puts a recipe without servings on the list as written", async () => {
    const { copy } = await plan(anna);
    const { list, added } = await toList(anna);
    expect(added).toMatchObject([{ recipeId: copy!.id, title: "Beef pie", amountMultiplier: 1, ingredientCount: 2 }]);
    expect(list.recipes).toMatchObject([{ recipeId: null, outsideRef: `${theMealDbKey}/1`, recipeTitle: "Beef pie", amountMultiplier: 1 }]);
    expect(list.recipes[0].items.map(({ name, amount, unit, food }) => [name, amount, unit, food?.id])).toEqual([["Beef", 500, "g", "beef"], ["Salt", null, "", "salt"]]);
    expect(await toList(ben)).toMatchObject({ added: [], skipped: [{ reason: "counted" }] });
    const { removed } = await ok<ShoppingRemoval>(anna, `/shopping-list/recipes/${list.recipes[0].id}`, "DELETE");
    await ok(anna, "/shopping-list/restore", "POST", { removed });
    expect(await toList(ben)).toMatchObject({ added: [], skipped: [{ reason: "counted" }] });
  });

  it("counts cooking it without a copy, for the history and the rules", async () => {
    await createPublicRecipe(app, admin, "Soup");
    const { id } = await ok<{ id: string }>(anna, "/cooked", "POST", beefPie);
    const now = Date.now();
    const history = (user: TestUser, scope = "household") => ok<CookingHistory>(user, `/cooked?from=${new Date(now - 60_000).toISOString()}&to=${new Date(now + 60_000).toISOString()}&scope=${scope}`);
    expect(await history(ben)).toMatchObject({ items: [{ id, cook: { userId: anna.id, own: false }, recipe: { id: "1", title: "Beef pie", server: { key: theMealDbKey } } }], totals: { meals: 1, recipes: 1 } });
    expect((await history(ben, "me")).items).toEqual([]);
    const count = async (more: Record<string, unknown>) => (await ok<{ matchCount: number }>(ben, "/meal-plan/rules/preview", "POST", { slotIds: [dinner], weekdays: [1], includeDiscover: true, ...more })).matchCount;
    expect(await count({})).toBe(3);
    expect(await count({ notCookedDays: 7 })).toBe(2);
    expect((await call(app, ben, `/cooked/${id}`, { method: "DELETE" })).status).toBe(404);
    await ok(anna, `/cooked/${id}`, "DELETE");
    expect((await history(anna)).items).toEqual([]);
  });

  it("keeps a recipe whose source is gone in the history, by its name", async () => {
    await ok(anna, "/cooked", "POST", beefPie);
    await removeSource();
    const range = `from=${new Date(Date.now() - 60_000).toISOString()}&to=${new Date(Date.now() + 60_000).toISOString()}`;
    expect(await ok<CookingHistory>(ben, `/cooked?${range}&scope=household`)).toMatchObject({ items: [{ title: "Beef pie", recipe: null }], totals: { meals: 1, recipes: 1 } });
    expect((await ok<CookingHistory>(admin, `/cooked?${range}`)).items).toEqual([]);
  });

  it("logs only what Discover or the plan has, and never the future", async () => {
    const cook = (user: TestUser | undefined, body: unknown) => call(app, user, "/cooked", { body });
    expect((await cook(undefined, beefPie)).status).toBe(401);
    expect((await cook(anna, { ...beefPie, recipeId: "999" })).status).toBe(404);
    expect((await cook(anna, { ...beefPie, cookedAt: "2099-01-01T00:00:00Z" })).status).toBe(400);
    await plan(anna);
    await removeSource();
    expect((await cook(ben, beefPie)).status).toBe(201);
    expect((await cook(admin, beefPie)).status).toBe(404);
  });

  it("shows it in the calendar with a link to the plan's copy", async () => {
    const { copy } = await plan(anna, { date: addDays(dateInZone(new Date(), "UTC"), 2) });
    const { url } = await ok<{ url: string }>(anna, "/meal-plan/calendar-feed", "POST");
    const feed = (await (await app.request(new URL(url).pathname)).text()).replaceAll("\r\n ", "");
    expect(feed).toContain(": Beef pie");
    expect(feed).toContain(`/meal-plan/recipe/${copy!.id}`);
  });

  it("goes into the export whole", async () => {
    // Only the personal plan is exported
    const { slots } = (await week(admin)).plan;
    await plan(admin, { slotId: slots[0].id });
    await ok(admin, "/cooked", "POST", beefPie);
    const { data } = buildUserExport(test.ctx, test.ctx.db.select().from(user).where(eq(user.id, admin.id)).get()!);
    expect(data.mealPlan!.entries).toMatchObject([{ title: "Beef pie", recipeId: null, copy: { server: { name: "TheMealDB" }, recipe: { title: "Beef pie", ingredientCategories: [{ ingredients: [{ name: "Beef" }, { name: "Salt" }] }] } } }]);
    expect(data.cookedElsewhere).toMatchObject([{ serverKey: theMealDbKey, recipeId: "1", title: "Beef pie" }]);
  });

  describe("imported from an export", () => {
    interface Imported {
      state: string;
      summary: { imported: { cooked: number; planEntries: number } } | null;
    }

    async function exportedData() {
      const { slots } = (await week(admin)).plan;
      await plan(admin, { slotId: slots[0].id, servings: 2 });
      await ok(admin, "/cooked", "POST", beefPie);
      await ok(admin, "/meal-plan/shopping-list", "POST", { from: monday, to: monday });
      const { data } = buildUserExport(test.ctx, test.ctx.db.select().from(user).where(eq(user.id, admin.id)).get()!);
      return data;
    }

    const exported = async () => zipOf({ "export.json": await exportedData() });

    async function importInto(person: TestUser, file: Uint8Array, options: Partial<ImportRunInput> = {}): Promise<Imported> {
      const uploaded = await uploadImport(app, person, "export.zip", file);
      expect(uploaded.status).toBe(201);
      const { id } = await jsonOf(uploaded);
      await ok(person, `/me/imports/${id}/run`, "POST", { planning: true, ...options });
      await test.ctx.imports.get(id)!.finished;
      return ok(person, `/me/imports/${id}`);
    }

    let carla: TestUser;
    beforeEach(async () => {
      carla = await createTestUser(test.ctx);
    });

    it("comes back whole, with its pictures, the cooked entry and its place on the shopping list", async () => {
      const file = await exported();
      expect(await importInto(carla, file)).toMatchObject({ state: "done", summary: { imported: { cooked: 1, planEntries: 1 } } });
      const [entry] = (await week(carla)).entries;
      expect(entry).toMatchObject({ title: "Beef pie", servings: 2, copy: { recipeId: "1", server: { key: theMealDbKey } }, recipe: { hasCover: true } });
      expect(test.ctx.db.select().from(plannedRecipes).where(eq(plannedRecipes.id, entry.copy!.id)).get()!.pictures).toMatchObject({ cover: expect.any(String) });
      expect((await ok<ShoppingList>(carla, "/shopping-list")).recipes).toMatchObject([{ recipeId: null, outsideRef: `${theMealDbKey}/1` }]);
      // Again: nothing twice
      expect((await importInto(carla, file)).summary!.imported).toMatchObject({ cooked: 0, planEntries: 1 });
      expect((await week(carla)).entries).toHaveLength(1);
      expect(copiesIn()).toEqual(["1", "1"]);
    });

    it("is kept once for all its meals", async () => {
      const data = await exportedData();
      const [entry] = data.mealPlan!.entries;
      data.mealPlan!.entries.push({ ...entry, date: tuesday });
      await importInto(carla, await zipOf({ "export.json": data }));
      const [first, second] = (await week(carla)).entries;
      expect(second).toMatchObject({ date: tuesday, copy: first.copy });
      expect(copiesIn()).toEqual(["1", "1"]);
    });

    it("gives way to a recipe of the file that the same meal or shopping group names", async () => {
      const own = await createRecipe(app, admin, { title: "Own pie" });
      const data = await exportedData();
      data.mealPlan!.entries[0].recipeId = own.id;
      data.shoppingList!.recipes[0].recipeId = own.id;
      await importInto(carla, await zipOf({ "export.json": data }));
      expect((await week(carla)).entries).toMatchObject([{ title: "Own pie", recipeId: expect.any(String), copy: null }]);
      expect((await ok<ShoppingList>(carla, "/shopping-list")).recipes).toMatchObject([{ recipeId: expect.any(String), outsideRef: null }]);
      expect(copiesIn()).toEqual(["1"]);
    });

    it("stays out when the history and the plan are not wanted", async () => {
      expect((await importInto(carla, await exported(), { history: false, planning: false })).summary!.imported).toMatchObject({ cooked: 0, planEntries: 0 });
      expect((await week(carla)).entries).toEqual([]);
      expect(copiesIn()).toEqual(["1"]);
    });

    it("comes back without pictures when the source is not here, and can be opened", async () => {
      const file = await exported();
      await removeSource();
      await importInto(carla, file);
      const [entry] = (await week(carla)).entries;
      expect(entry).toMatchObject({ title: "Beef pie", recipe: { hasCover: false } });
      expect(await ok(carla, `/meal-plan/recipes/${entry.copy!.id}`)).toMatchObject({ title: "Beef pie", isInDiscover: false, ingredientCategories: [{ ingredients: [{ name: "Beef" }, { name: "Salt" }] }] });
    });
  });
});

describe("rules with recipes from Discover", () => {
  const addRule = (more: Record<string, unknown> = {}) => ok<MealPlanRule>(anna, "/meal-plan/rules", "POST", { name: "Dinners", slotIds: [dinner], weekdays: [1, 2, 3, 4, 5, 6, 7], includeDiscover: true, ...more });
  const fill = (from = monday, to = monday) => ok<MealPlanFillResult>(anna, "/meal-plan/fill", "POST", { from, to });

  async function offerMeals(meals: ReturnType<typeof mealOf>[]): Promise<void> {
    network.meals.list = meals;
    await removeSource();
    await addSource();
  }

  it("pick saved recipes only until switched on", async () => {
    const { id, includeDiscover } = await addRule({ includeDiscover: undefined });
    expect(includeDiscover).toBe(false);
    expect((await fill()).filled).toBe(0);
    await ok(anna, `/meal-plan/rules/${id}`, "PUT", { name: "Dinners", slotIds: [dinner], weekdays: [1], includeDiscover: true });
    const { entries } = await fill();
    expect(entries).toMatchObject([{ copy: { server: { name: "TheMealDB" } }, source: { type: "rule", ruleId: id } }]);
  });

  it("count public recipes of this server, and a copy and its original as one", async () => {
    await createPublicRecipe(app, admin, "Soup");
    expect((await addRule()).matchCount).toBe(3);
    await ok(anna, `${source}/1/copy`, "POST");
    expect((await addRule()).matchCount).toBe(3);
  });

  it("never pick what has no time or label when the rule asks for one, and match main dishes to dinner", async () => {
    const idOf = (name: string) => test.ctx.db.select().from(categories).where(eq(categories.name, name)).get()!.id;
    expect((await addRule({ maxTotalMinutes: 60 })).matchCount).toBe(0);
    expect((await addRule({ categoryIds: [idOf("Dinner")] })).matchCount).toBe(2);
    expect((await addRule({ categoryIds: [idOf("Breakfast")] })).matchCount).toBe(0);
  });

  it("leave out what somebody does not eat", async () => {
    await offerMeals([...network.meals.list, mealOf("3", "Dal", { strCategory: "Vegan", strIngredient1: "Lentils" })]);
    await ok(ben, "/me/dietary-needs", "PUT", { diet: "vegetarian", avoids: [] });
    expect((await addRule()).matchCount).toBe(1);
    expect((await fill()).entries.map(({ title }) => title)).toEqual(["Dal"]);
  });

  it("do not repeat a recipe that was planned from Discover and then saved", async () => {
    await addRule({ noRepeatDays: 30 });
    await plan(anna);
    const copy = await ok<Recipe>(anna, `${source}/1/copy`, "POST");
    await updateRecipe(app, anna, copy, { visibility: "household" });
    const { entries } = await fill(monday, "2027-01-06");
    expect(entries.map(({ title }) => title)).toEqual(["Beef pie", "Corned beef"]);
  });

  it("change a pick for another one, and answer 409 without one", async () => {
    await addRule({ noRepeatDays: 30 });
    const entry = await plan(anna);
    expect(await ok(anna, `/meal-plan/entries/${entry.id}/reroll`, "POST")).toMatchObject({ id: entry.id, title: "Corned beef", copy: { recipeId: "2" } });
    expect(copiesIn()).toEqual(["2"]);
    await plan(anna, { date: tuesday });
    expect((await call(app, anna, `/meal-plan/entries/${entry.id}/reroll`, { method: "POST" })).status).toBe(409);
  });

  it("take the saved copy of what a slot holds for the same recipe", async () => {
    await addRule();
    const entry = await plan(anna);
    const copy = await ok<Recipe>(anna, `${source}/1/copy`, "POST");
    await updateRecipe(app, anna, copy, { visibility: "household" });
    const matches = await ok<MealPlanMatches>(anna, `/meal-plan/matches?date=${monday}&slotId=${dinner}`);
    expect(matches.matches.map(({ recipe }) => recipe.title)).toEqual(["Corned beef"]);
    await removeSource();
    expect((await call(app, anna, `/meal-plan/entries/${entry.id}/reroll`, { method: "POST" })).status).toBe(409);
  });

  it("show Discover recipes among the matches of a slot, without the one it holds", async () => {
    await addRule();
    await plan(anna);
    const matches = await ok<MealPlanMatches>(ben, `/meal-plan/matches?date=${monday}&slotId=${dinner}`);
    expect(matches).toMatchObject({ total: 1, matches: [{ recipe: { id: "2", server: { key: theMealDbKey } } }] });
    expect(await ok<MealPlanMatches>(ben, `/meal-plan/matches?date=${monday}&slotId=${lunch}`)).toMatchObject({ total: 0 });
  });

  it("let suggestions use Discover too", async () => {
    await offerMeals([mealOf("1", "Leek pie", { strIngredient1: "Leek" }), mealOf("2", "Leek soup", { strIngredient1: "Leek" })]);
    const [today, tomorrow] = [0, 1].map((days) => addDays(dateInZone(new Date(), "UTC"), days));
    const own = await createRecipe(app, anna, { title: "Stew", visibility: "household", ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "Leek", amount: 500, unit: "g" }] }] });
    await plan(anna, { date: today, recipeId: own.id, serverKey: undefined });
    const suggested = async () => (await ok<MealPlanSuggestions>(anna, `/meal-plan/suggestions?date=${tomorrow}`)).suggestions.map(({ recipe, shared }) => [recipe.title, shared]);
    expect(await suggested()).toEqual([]);
    await addRule();
    expect((await suggested()).toSorted()).toEqual([["Leek pie", ["leek"]], ["Leek soup", ["leek"]]]);
    await plan(anna, { date: tomorrow });
    expect(await suggested()).toEqual([["Leek soup", ["leek"]]]);
  });
});

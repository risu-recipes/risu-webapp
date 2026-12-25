import type { MealPlanEntry, MealPlanFillResult, MealPlanInfo, MealPlanMatches, MealPlanRule, MealPlanSuggestions, MealPlanView, PlanToListResult } from "@risu/shared/mealPlan";
import type { ShoppingList, ShoppingRemoval } from "@risu/shared/shopping";
import type { TestUser } from "../test/authHelpers";
import { householdTopic, userTopic } from "@risu/shared/live";
import { mergeItems } from "@risu/shared/shoppingMerge";
import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { categories, mealPlanEntries, mealPlanRules, mealPlans, mealPlanSlots, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { runDailyFill } from "../lib/mealPlan/fill";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold, leaveHousehold } from "../test/householdHelpers";
import { photoWithGps, uploadPicture } from "../test/images";
import { listen } from "../test/liveHelpers";
import { createRandom } from "../test/random";
import { restoreClock } from "../test/timing";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const callMealPlan = (user: TestUser | undefined, path: string, method?: string, body?: unknown) => call(app, user, `/meal-plan${path}`, { method, body });

async function ok<T>(user: TestUser, path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await callMealPlan(user, path, method, body);
  expect(response.status).toBeLessThan(300);
  return response.status === 204 ? (undefined as T) : ((await jsonOf(response)) as T);
}

const view = (user: TestUser, from = "2026-12-01", to = "2026-12-31") => ok<MealPlanView>(user, `?from=${from}&to=${to}`);
const slotIds = async (user: TestUser) => Object.fromEntries((await view(user)).plan.slots.map((slot) => [slot.key ?? slot.name, slot.id])) as Record<string, string>;

async function setup() {
  const admin = await createTestUser(test.ctx, { role: "admin" });
  return { admin, alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

const createRecipeForFour = (user: TestUser, overrides: Record<string, unknown> = {}) =>
  createRecipe(app, user, {
    title: "Bread",
    amountsTo: { amount: 4, unit: "servings" },
    ingredientCategories: [{ name: "", ingredients: [{ id: "flour", name: "Flour", amount: 200, unit: "g" }] }],
    ...overrides,
  });

async function newCategory(admin: TestUser, name: string) {
  const response = await request(app, "/api/v1/admin/categories", { method: "POST", body: { name }, cookie: admin.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const putEntry = (user: TestUser, date: string, slotId: string, content: Record<string, unknown>) => ok<MealPlanEntry>(user, "/entries", "POST", { date, slotId, ...content });
const rule = (slotId: string, overrides: Record<string, unknown> = {}) => ({ name: "Any", slotIds: [slotId], weekdays: [1, 2, 3, 4, 5, 6, 7], ...overrides });
const newRule = (user: TestUser, body: unknown) => ok<MealPlanRule>(user, "/rules", "POST", body);
const entriesOf = (user: TestUser, from: string, to: string) => view(user, from, to).then((result) => result.entries);

describe("access", () => {
  it("answers 401 to visitors and 403 to banned users on every route", async () => {
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    const routes: [string, string, unknown?][] = [
      ["?from=2026-12-01&to=2026-12-07", "GET"],
      ["/slots", "PUT", { slots: [{ name: "x" }] }],
      ["/settings", "PATCH", { fillDays: 3 }],
      ["/rules", "GET"],
      ["/rules", "POST", rule("s")],
      ["/rules/preview", "POST", rule("s")],
      ["/rules/r", "PUT", rule("s")],
      ["/rules/r", "DELETE"],
      ["/entries", "POST", { date: "2026-12-01", slotId: "s", title: "x" }],
      ["/entries/e", "PATCH", { note: "x" }],
      ["/entries/e", "DELETE"],
      ["/entries/e/reroll", "POST"],
      ["/fill", "POST", {}],
      ["/shopping-list", "POST", { from: "2026-12-01", to: "2026-12-02" }],
      ["/suggestions?date=2026-12-02", "GET"],
    ];
    for (const [path, method, body] of routes) {
      expect((await callMealPlan(undefined, path, method, body)).status).toBe(401);
      expect((await callMealPlan(banned, path, method, body)).status).toBe(403);
    }
  });

  it("keeps plans apart: another user's entry, rule and slot are 404 or 400", async () => {
    const { alice, bob } = await setup();
    const aliceSlots = await slotIds(alice);
    const entry = await putEntry(alice, "2026-12-01", aliceSlots.dinner, { title: "Soup" });
    const created = await newRule(alice, rule(aliceSlots.dinner));
    await view(bob);
    expect((await callMealPlan(bob, `/entries/${entry.id}`, "PATCH", { note: "x" })).status).toBe(404);
    expect((await callMealPlan(bob, `/entries/${entry.id}`, "DELETE")).status).toBe(404);
    expect((await callMealPlan(bob, `/entries/${entry.id}/reroll`, "POST")).status).toBe(404);
    expect((await callMealPlan(bob, `/rules/${created.id}`, "DELETE")).status).toBe(404);
    expect((await callMealPlan(bob, "/entries", "POST", { date: "2026-12-01", slotId: aliceSlots.dinner, title: "x" })).status).toBe(400);
    expect(await entriesOf(bob, "2026-12-01", "2026-12-31")).toEqual([]);
  });
});

describe("the plan and its slots", () => {
  it("starts with breakfast, lunch and dinner in the user's time zone", async () => {
    const { alice } = await setup();
    test.ctx.db.update(userTable).set({ timezone: "Europe/Berlin" }).where(eq(userTable.id, alice.id)).run();
    const { plan } = await view(alice);
    expect(plan.slots.map((slot) => [slot.name, slot.key, slot.position])).toEqual([["Breakfast", "breakfast", 0], ["Lunch", "lunch", 1], ["Dinner", "dinner", 2]]);
    expect(plan).toMatchObject({ household: null, timezone: "Europe/Berlin", fillDays: 7, showPastDays: false, version: 0 });
    expect(plan.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("falls back to the server's time zone when the stored one is unknown", async () => {
    const { alice } = await setup();
    test.ctx.db.update(userTable).set({ timezone: "Mars/Olympus_Mons" }).where(eq(userTable.id, alice.id)).run();
    expect((await view(alice)).plan.timezone).toBe(test.ctx.config.server.timezone);
  });

  it("makes one rule per slot from the categories named like a default one, in any language", async () => {
    const { admin, alice } = await setup();
    test.ctx.db.delete(categories).run();
    const dinner = await newCategory(admin, "Dinner");
    const dinner2 = await newCategory(admin, "abendessen");
    const breakfast = await newCategory(admin, "Frühstück");
    await newCategory(admin, "Cake");
    await newCategory(admin, "Dessert");
    const { rules } = await ok<{ rules: MealPlanRule[] }>(alice, "/rules");
    const slots = await slotIds(alice);
    expect(rules.map((entry) => [entry.name, entry.slotIds, [...entry.categoryIds].sort()])).toEqual([
      ["Breakfast", [slots.breakfast], [breakfast.id]],
      ["Dinner", [slots.dinner], [dinner.id, dinner2.id].sort()],
    ]);
    expect(rules[0]).toMatchObject({ weekdays: [1, 2, 3, 4, 5, 6, 7], noRepeatDays: 7, labelScope: "household", broken: false });
  });

  it("renames, adds, reorders and removes slots, keeping ids", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await putEntry(alice, "2026-12-01", slots.lunch, { title: "Soup" });
    const { slots: all } = (await view(alice)).plan;
    const result = await ok<MealPlanInfo>(alice, "/slots", "PUT", {
      slots: [{ name: "Snack" }, { id: slots.dinner, name: "Dinner" }, { id: slots.breakfast, name: "Brunch" }],
    });
    expect(result.slots.map((slot) => [slot.name, slot.key])).toEqual([["Snack", null], ["Dinner", "dinner"], ["Brunch", null]]);
    expect(result.slots[1].id).toBe(slots.dinner);
    expect(all).toHaveLength(3);
    // the lunch slot is gone with its entry
    expect(await entriesOf(alice, "2026-12-01", "2026-12-31")).toEqual([]);
  });

  it("removes a deleted slot from the rules that used it", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const both = await newRule(alice, rule(slots.lunch, { slotIds: [slots.lunch, slots.dinner] }));
    const only = await newRule(alice, rule(slots.lunch));
    await ok(alice, "/slots", "PUT", { slots: [{ id: slots.dinner, name: "Dinner" }] });
    const { rules } = await ok<{ rules: MealPlanRule[] }>(alice, "/rules");
    expect(rules.find((entry) => entry.id === both.id)?.slotIds).toEqual([slots.dinner]);
    expect(rules.find((entry) => entry.id === only.id)).toMatchObject({ slotIds: [], broken: true, matchCount: 0 });
  });

  it("refuses a stale list that would remove a slot added since, and accepts stale reorders", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const { version } = (await view(alice)).plan;
    const stale = [
      { id: slots.dinner, name: "Dinner" },
      { id: slots.lunch, name: "Lunch" },
      { id: slots.breakfast, name: "Breakfast" },
    ];
    // another device adds a snack slot and plans something in it
    const added = await ok<MealPlanInfo>(alice, "/slots", "PUT", { slots: [...[...stale].reverse(), { name: "Snack" }], baseVersion: version });
    const snack = added.slots.find((slot) => slot.name === "Snack")!;
    await putEntry(alice, "2026-12-01", snack.id, { title: "Apples" });

    const response = await callMealPlan(alice, "/slots", "PUT", { slots: stale, baseVersion: version });
    expect(response.status).toBe(409);
    expect(((await jsonOf(response)) as { error: string }).error).toBe("plan_changed");
    expect((await view(alice)).plan.slots.map((slot) => slot.name)).toEqual(["Breakfast", "Lunch", "Dinner", "Snack"]);
    expect((await entriesOf(alice, "2026-12-01", "2026-12-01")).map((entry) => entry.title)).toEqual(["Apples"]);

    // a stale reorder that keeps every slot still goes through, and so does a removal at the current version
    const reordered = await ok<MealPlanInfo>(alice, "/slots", "PUT", { slots: [...stale, { id: snack.id, name: "Snack" }], baseVersion: version });
    expect(reordered.slots.map((slot) => slot.name)).toEqual(["Dinner", "Lunch", "Breakfast", "Snack"]);
    await ok(alice, "/slots", "PUT", { slots: stale, baseVersion: reordered.version });
    expect((await view(alice)).plan.slots).toHaveLength(3);
  });

  it("rejects unknown and repeated slot ids, an empty list and too many slots", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    for (const body of [{ slots: [{ id: "nope", name: "x" }] }, { slots: [{ id: slots.lunch, name: "a" }, { id: slots.lunch, name: "b" }] }, { slots: [] }, { slots: Array.from({ length: 9 }, (_, i) => ({ name: `s${i}` })) }]) {
      expect((await callMealPlan(alice, "/slots", "PUT", body)).status).toBe(400);
    }
  });

  it("changes the fill-ahead days", async () => {
    const { alice } = await setup();
    expect((await ok<MealPlanInfo>(alice, "/settings", "PATCH", { fillDays: 14 })).fillDays).toBe(14);
    expect((await callMealPlan(alice, "/settings", "PATCH", { fillDays: 0 })).status).toBe(400);
    expect((await callMealPlan(alice, "/settings", "PATCH", { fillDays: 29 })).status).toBe(400);
  });

  it("shows past days only when turned on, and keeps the other setting when one is changed", async () => {
    const { alice } = await setup();
    expect((await view(alice)).plan.showPastDays).toBe(false);
    const on = await ok<MealPlanInfo>(alice, "/settings", "PATCH", { showPastDays: true });
    expect(on).toMatchObject({ showPastDays: true, fillDays: 7 });
    expect((await ok<MealPlanInfo>(alice, "/settings", "PATCH", { fillDays: 5 }))).toMatchObject({ showPastDays: true, fillDays: 5 });
    expect((await ok<MealPlanInfo>(alice, "/settings", "PATCH", { showPastDays: false })).showPastDays).toBe(false);
    expect((await callMealPlan(alice, "/settings", "PATCH", { showPastDays: "yes" })).status).toBe(400);
  });

  it("fills and plans entries as before whatever the past days setting is", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await newRule(alice, rule(slots.dinner));
    await ok(alice, "/settings", "PATCH", { fillDays: 3, showPastDays: true });
    const filled = await ok<MealPlanFillResult>(alice, "/fill", "POST");
    expect(filled.filled).toBe(3);
    expect(filled.plan.showPastDays).toBe(true);
  });
});

describe("using up ingredients", () => {
  const lines = (...items: [string, number, string][]) => [{ name: "", ingredients: items.map(([name, amount, unit], index) => ({ id: `i${index}`, name, amount, unit })) }];
  const creamSauce = lines(["Heavy cream", 200, "ml"], ["Parsley", 1, "bunch"]);
  const mushroomPasta = lines(["Heavy cream", 200, "ml"], ["Parsley", 1, "bunch"], ["Mushrooms", 400, "g"]);
  const leekSoup = lines(["Leek", 2, ""], ["Heavy cream", 100, "ml"], ["Salt", 1, "tsp"]);
  const gratin = lines(["Leek", 1, ""], ["Potatoes", 4, ""]);
  const salad = lines(["Tomatoes", 3, ""], ["Cucumber", 1, ""]);
  const risotto = lines(["Mushrooms", 300, "g"], ["Rice", 200, "g"]);
  const suggestions = (user: TestUser, date: string) => ok<MealPlanSuggestions>(user, `/suggestions?date=${date}`);
  const at = (instant: string) => setSystemTime(new Date(instant));

  afterEach(restoreClock);

  it("is on by default and a plan setting like the others", async () => {
    const { alice, bob } = await setup();
    expect((await view(alice)).plan.useUpIngredients).toBe(true);
    expect(await ok<MealPlanInfo>(alice, "/settings", "PATCH", { useUpIngredients: false })).toMatchObject({ useUpIngredients: false, fillDays: 7, showPastDays: false });
    expect((await callMealPlan(alice, "/settings", "PATCH", { useUpIngredients: "yes" })).status).toBe(400);
    // The household shares it
    createHousehold(test.ctx, [alice, bob]);
    await ok(alice, "/settings", "PATCH", { useUpIngredients: false });
    expect((await view(bob)).plan.useUpIngredients).toBe(false);
  });

  it("suggests recipes that share fresh foods with the days before, best first", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Leek soup", ingredientCategories: leekSoup });
    const sauce = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: creamSauce });
    const pasta = await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    const gratinRecipe = await createRecipeForFour(alice, { title: "Gratin", ingredientCategories: gratin });
    await createRecipeForFour(alice, { title: "Salad", ingredientCategories: salad });
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: soup.id });
    await putEntry(alice, "2026-12-24", slots.dinner, { recipeId: sauce.id });
    const { suggestions: found } = await suggestions(alice, "2026-12-25");
    // The planned recipes are not suggested again, and the salad shares nothing
    expect(found.map(({ recipe, ...rest }) => ({ id: recipe.id, title: recipe.title, ...rest }))).toEqual([
      { id: pasta.id, title: "Mushroom pasta", shared: ["heavy-cream", "parsley"], days: ["2026-12-23", "2026-12-24"], toBuy: 1 },
      { id: gratinRecipe.id, title: "Gratin", shared: ["leek"], days: ["2026-12-23"], toBuy: 1 },
    ]);
  });

  it("does not suggest a recipe planned in another slot of the same day", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Leek soup", ingredientCategories: leekSoup });
    const pasta = await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    const gratinRecipe = await createRecipeForFour(alice, { title: "Gratin", ingredientCategories: gratin });
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: soup.id });
    await putEntry(alice, "2026-12-24", slots.lunch, { recipeId: pasta.id });
    const { suggestions: found } = await suggestions(alice, "2026-12-24");
    expect(found.map((suggestion) => suggestion.recipe.id)).toEqual([gratinRecipe.id]);
  });

  it("looks only at the days from today up to the day before the slot", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Leek soup", ingredientCategories: leekSoup });
    await createRecipeForFour(alice, { title: "Gratin", ingredientCategories: gratin });
    at("2026-12-20T10:00:00Z");
    await putEntry(alice, "2026-12-22", slots.dinner, { recipeId: soup.id });
    at("2026-12-23T10:00:00Z");
    // The soup was on a day that is over
    expect((await suggestions(alice, "2026-12-24")).suggestions).toEqual([]);
    await putEntry(alice, "2026-12-24", slots.lunch, { recipeId: soup.id });
    // Not the slot's own day, nor today or days before it
    expect((await suggestions(alice, "2026-12-24")).suggestions).toEqual([]);
    expect((await suggestions(alice, "2026-12-23")).suggestions).toEqual([]);
    expect((await suggestions(alice, "2026-12-25")).suggestions).toHaveLength(1);
    expect((await callMealPlan(alice, "/suggestions?date=soon")).status).toBe(400);
  });

  it("suggests only what the plan may pick: in a household no member's private recipes", async () => {
    const { alice, bob } = await setup();
    at("2026-12-23T10:00:00Z");
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Leek soup", visibility: "household", ingredientCategories: leekSoup });
    await createRecipeForFour(bob, { title: "Private gratin", ingredientCategories: gratin });
    const shared = await createRecipeForFour(bob, { title: "Household gratin", visibility: "household", ingredientCategories: gratin });
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: soup.id });
    expect((await suggestions(bob, "2026-12-24")).suggestions.map((suggestion) => suggestion.recipe.id)).toEqual([shared.id]);
    // Someone outside the household gets nothing of it
    const carol = await createTestUser(test.ctx);
    expect((await suggestions(carol, "2026-12-24")).suggestions).toEqual([]);
  });

  it("suggests a recipe another member saved while the viewer may read it, as a summary, and not once its owner is banned", async () => {
    const { alice, bob } = await setup();
    at("2026-12-23T10:00:00Z");
    createHousehold(test.ctx, [alice, bob]);
    const carol = await createTestUser(test.ctx);
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Leek soup", visibility: "household", ingredientCategories: leekSoup });
    const pie = await createRecipeForFour(carol, { title: "Leek pie", visibility: "public", ingredientCategories: gratin });
    expect((await request(app, `/api/v1/recipes/${pie.id}/save`, { method: "PUT", cookie: bob.cookie })).status).toBeLessThan(300);
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: soup.id });
    // Bob saved it, Alice never did: the answer carries the recipe, so her sheet needs nothing of her own library
    const [found] = (await suggestions(alice, "2026-12-24")).suggestions;
    expect(found.recipe).toMatchObject({ id: pie.id, title: "Leek pie" });
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, carol.id)).run();
    expect((await suggestions(alice, "2026-12-24")).suggestions).toEqual([]);
  });

  it("leaves out water, long keepers, foods without a keeping time and what a staple stands for, at the API too", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const staples = (foodIds: string[]) => request(app, "/api/v1/staples", { method: "PUT", body: { foodIds }, cookie: alice.cookie });
    expect((await staples(["cherry-tomato"])).status).toBe(200);
    const soup = await createRecipeForFour(alice, { title: "Tomato soup", ingredientCategories: lines(["Tomatoes", 6, ""], ["Water", 1, "l"], ["Rice", 200, "g"], ["Ice cubes", 6, ""]) });
    const tomatoSalad = await createRecipeForFour(alice, { title: "Tomato salad", ingredientCategories: lines(["Tomatoes", 3, ""], ["Cucumber", 1, ""]) });
    await createRecipeForFour(alice, { title: "Rice bowl", ingredientCategories: lines(["Rice", 150, "g"], ["Water", 300, "ml"], ["Ice cubes", 4, ""]) });
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: soup.id });
    // Cherry tomatoes at home stand for tomatoes, water and rice are always there, ice cubes keep for no known time
    expect((await suggestions(alice, "2026-12-24")).suggestions).toEqual([]);
    // Tomatoes at home do not stand for cherry tomatoes: those still have to be used up, by a recipe with either
    expect((await staples(["tomato"])).status).toBe(200);
    const pasta = await createRecipeForFour(alice, { title: "Cherry tomato pasta", ingredientCategories: lines(["Cherry tomatoes", 250, "g"], ["Spaghetti", 200, "g"]) });
    const bruschetta = await createRecipeForFour(alice, { title: "Bruschetta", ingredientCategories: lines(["Cherry tomatoes", 200, "g"], ["Baguette", 1, ""]) });
    await putEntry(alice, "2026-12-23", slots.lunch, { recipeId: pasta.id });
    const found = (await suggestions(alice, "2026-12-24")).suggestions;
    expect(found.map((suggestion) => suggestion.recipe.id).sort()).toEqual([bruschetta.id, tomatoSalad.id].sort());
    expect(found.every((suggestion) => suggestion.shared.join() === "cherry-tomato")).toBe(true);
  });

  it("uses the plan's today in its time zone for suggestions and for the daily fill", async () => {
    const { alice } = await setup();
    test.ctx.db.update(userTable).set({ timezone: "Pacific/Kiritimati" }).where(eq(userTable.id, alice.id)).run();
    // 12:00 UTC on the 23rd is already the 24th on Kiritimati (UTC+14)
    const noon = new Date("2026-12-23T12:00:00Z");
    setSystemTime(noon);
    const slots = await slotIds(alice);
    const sauce = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: creamSauce });
    const pasta = await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    await createRecipeForFour(alice, { title: "Risotto", ingredientCategories: risotto });
    await createRecipeForFour(alice, { title: "Salad", ingredientCategories: salad });
    await createRecipeForFour(alice, { title: "Gratin", ingredientCategories: gratin });
    await newRule(alice, rule(slots.dinner, { noRepeatDays: 7 }));
    await ok(alice, "/settings", "PATCH", { fillDays: 2 });
    await putEntry(alice, "2026-12-24", slots.dinner, { recipeId: sauce.id });
    // The 24th is today there, so it gets no suggestions; the 25th uses up the sauce's cream and parsley
    expect((await suggestions(alice, "2026-12-24")).suggestions).toEqual([]);
    expect((await suggestions(alice, "2026-12-25")).suggestions.map((suggestion) => suggestion.recipe.id)).toEqual([pasta.id]);
    // The daily job fills the 25th with it: a few runs show it is not luck
    for (let seed = 1; seed <= 4; seed += 1) {
      test.ctx.db.update(mealPlans).set({ lastFilledOn: null }).run();
      test.ctx.db.delete(mealPlanEntries).where(eq(mealPlanEntries.date, "2026-12-25")).run();
      expect(runDailyFill(test.ctx, noon, createRandom(seed))).toBe(1);
      expect((await entriesOf(alice, "2026-12-25", "2026-12-25")).map((entry) => entry.title)).toEqual(["Mushroom pasta"]);
    }
  });

  it("gives no preference to a recipe planned by hand in another slot of the slot's day", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const sauce = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: creamSauce });
    const pasta = await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    await createRecipeForFour(alice, { title: "Parsley potatoes", ingredientCategories: lines(["Parsley", 1, "bunch"], ["Potatoes", 6, ""]) });
    await createRecipeForFour(alice, { title: "Salad", ingredientCategories: salad });
    await newRule(alice, rule(slots.dinner, { noRepeatDays: null }));
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: sauce.id });
    await putEntry(alice, "2026-12-24", slots.lunch, { recipeId: pasta.id });
    for (let round = 0; round < 4; round += 1) {
      const result = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-24", to: "2026-12-24", regenerate: true });
      // The pasta shares the most, but it is already the day's lunch
      expect(result.entries.find((entry) => entry.date === "2026-12-24" && entry.slotId === slots.dinner)?.title).toBe("Parsley potatoes");
    }
  });

  it("makes the fill prefer recipes that use up what the days before need, in date order", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const sauce = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: creamSauce });
    await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    await createRecipeForFour(alice, { title: "Risotto", ingredientCategories: risotto });
    await createRecipeForFour(alice, { title: "Salad", ingredientCategories: salad });
    await newRule(alice, rule(slots.dinner, { noRepeatDays: 7 }));
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: sauce.id });
    // The fill picks at random among equals, so a few rounds show it is not luck
    for (let round = 0; round < 5; round += 1) {
      const result = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-24", to: "2026-12-25", regenerate: true });
      expect(result.filled).toBe(2);
      // The pasta uses the cream and parsley of the 23rd, the risotto the mushrooms the pasta needs on the 24th
      expect(result.entries.filter((entry) => entry.date > "2026-12-23").map((entry) => [entry.date, entry.title])).toEqual([["2026-12-24", "Mushroom pasta"], ["2026-12-25", "Risotto"]]);
    }
  });

  it("leaves the fill random while it is off", async () => {
    const { alice } = await setup();
    at("2026-12-23T10:00:00Z");
    const slots = await slotIds(alice);
    const sauce = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: creamSauce });
    await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: mushroomPasta });
    await createRecipeForFour(alice, { title: "Risotto", ingredientCategories: risotto });
    await createRecipeForFour(alice, { title: "Salad", ingredientCategories: salad });
    await newRule(alice, rule(slots.dinner, { noRepeatDays: 7 }));
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: sauce.id });
    await ok(alice, "/settings", "PATCH", { useUpIngredients: false });
    const picks = new Set<string>();
    for (let round = 0; round < 12; round += 1) {
      const result = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-24", to: "2026-12-24", regenerate: true });
      picks.add(result.entries.find((entry) => entry.date === "2026-12-24")!.title);
    }
    expect(picks.size).toBeGreaterThan(1);
  });
});

describe("recipes that fit the rules of a slot", () => {
  const matches = (user: TestUser, date: string, slotId: string, rest = "") => ok<MealPlanMatches>(user, `/matches?date=${date}&slotId=${slotId}${rest}`);
  const titlesOf = (result: MealPlanMatches) => result.matches.map((match) => match.recipe.title);
  const lines = (...names: string[]) => [{ name: "", ingredients: names.map((name, index) => ({ id: `i${index}`, name, amount: 200, unit: "g" })) }];
  // 2026-12-25 is a Friday
  const friday = "2026-12-25";

  beforeEach(() => setSystemTime(new Date("2026-12-23T10:00:00Z")));
  afterEach(restoreClock);

  /** Without the rules a new plan starts with */
  async function planOf(user: TestUser) {
    const slots = await slotIds(user);
    test.ctx.db.delete(mealPlanRules).run();
    return slots;
  }

  it("needs a session, a date and a slot of the plan", async () => {
    const { alice, bob } = await setup();
    const slots = await planOf(alice);
    expect((await callMealPlan(undefined, `/matches?date=${friday}&slotId=${slots.dinner}`)).status).toBe(401);
    expect((await callMealPlan(alice, `/matches?date=soon&slotId=${slots.dinner}`)).status).toBe(400);
    expect((await callMealPlan(alice, `/matches?date=${friday}`)).status).toBe(400);
    expect((await callMealPlan(alice, `/matches?date=${friday}&slotId=${slots.dinner}&limit=0`)).status).toBe(400);
    // Someone else's slot is not one of your plan
    expect((await callMealPlan(bob, `/matches?date=${friday}&slotId=${slots.dinner}`)).status).toBe(400);
  });

  it("lists what a rule of the slot and weekday allows: category, time, no repeats and not cooked recently", async () => {
    const { admin, alice } = await setup();
    const slots = await planOf(alice);
    const soup = await newCategory(admin, "Hot soups");
    await createRecipeForFour(alice, { title: "Leek soup", categoryIds: [soup.id], cookingTime: 1200 });
    await createRecipeForFour(alice, { title: "Slow soup", categoryIds: [soup.id], cookingTime: 7200 });
    const planned = await createRecipeForFour(alice, { title: "Planned soup", categoryIds: [soup.id], cookingTime: 1200 });
    const cooked = await createRecipeForFour(alice, { title: "Cooked soup", categoryIds: [soup.id], cookingTime: 1200 });
    await createRecipeForFour(alice, { title: "Cake", cookingTime: 1200 });
    await request(app, `/api/v1/recipes/${cooked.id}/cooked`, { method: "POST", cookie: alice.cookie, body: {} });
    await putEntry(alice, "2026-12-27", slots.lunch, { recipeId: planned.id });
    // Without a rule for the slot nothing fits
    expect(await matches(alice, friday, slots.dinner)).toEqual({ matches: [], total: 0 });
    await newRule(alice, rule(slots.dinner, { weekdays: [5], categoryIds: [soup.id], maxTotalMinutes: 30, noRepeatDays: 7, notCookedDays: 7 }));
    expect(titlesOf(await matches(alice, friday, slots.dinner))).toEqual(["Leek soup"]);
    // Not on a Saturday, nor for lunch
    expect((await matches(alice, "2026-12-26", slots.dinner)).total).toBe(0);
    expect((await matches(alice, friday, slots.lunch)).total).toBe(0);
  });

  it("leaves out the recipe the slot holds, which does not count as a repeat either", async () => {
    const { alice } = await setup();
    const slots = await planOf(alice);
    const soup = await createRecipeForFour(alice, { title: "Soup" });
    await createRecipeForFour(alice, { title: "Stew" });
    await newRule(alice, rule(slots.dinner, { noRepeatDays: 7 }));
    await putEntry(alice, friday, slots.dinner, { recipeId: soup.id });
    expect(titlesOf(await matches(alice, friday, slots.dinner))).toEqual(["Stew"]);
    await putEntry(alice, friday, slots.dinner, { title: "Leftovers" });
    expect(titlesOf(await matches(alice, friday, slots.dinner)).sort()).toEqual(["Soup", "Stew"]);
  });

  it("puts what uses up the days before first, then the longest unused, and counts all of them", async () => {
    const { alice } = await setup();
    const slots = await planOf(alice);
    const cream = await createRecipeForFour(alice, { title: "Cream sauce", ingredientCategories: lines("Heavy cream", "Parsley") });
    await createRecipeForFour(alice, { title: "Mushroom pasta", ingredientCategories: lines("Heavy cream", "Parsley", "Mushrooms") });
    await createRecipeForFour(alice, { title: "Parsley potatoes", ingredientCategories: lines("Parsley", "Potatoes") });
    const salad = await createRecipeForFour(alice, { title: "Salad", ingredientCategories: lines("Tomatoes") });
    await createRecipeForFour(alice, { title: "Porridge", ingredientCategories: lines("Oats") });
    await request(app, `/api/v1/recipes/${salad.id}/cooked`, { method: "POST", cookie: alice.cookie, body: {} });
    await newRule(alice, rule(slots.dinner));
    await putEntry(alice, "2026-12-24", slots.dinner, { recipeId: cream.id });
    const all = await matches(alice, friday, slots.dinner);
    expect(titlesOf(all)).toEqual(["Mushroom pasta", "Parsley potatoes", "Porridge", "Salad", "Cream sauce"]);
    expect(all.matches.map((match) => match.useUp)).toEqual([
      { shared: ["heavy-cream", "parsley"], days: ["2026-12-24"], toBuy: 1 },
      { shared: ["parsley"], days: ["2026-12-24"], toBuy: 1 },
      null,
      null,
      null,
    ]);
    const some = await matches(alice, friday, slots.dinner, "&limit=2");
    expect(some.total).toBe(5);
    expect(some.matches).toEqual(all.matches.slice(0, 2));
    // Today there is nothing to use up yet, and never while the setting is off
    expect((await matches(alice, "2026-12-23", slots.dinner)).matches.every((match) => match.useUp === null)).toBe(true);
    await ok(alice, "/settings", "PATCH", { useUpIngredients: false });
    expect((await matches(alice, friday, slots.dinner)).matches.every((match) => match.useUp === null)).toBe(true);
  });

  it("offers in a household only recipes every member may read, saved ones of others included", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    createHousehold(test.ctx, [alice, bob]);
    const slots = await planOf(alice);
    await createRecipeForFour(alice, { title: "Alice private" });
    await createRecipeForFour(bob, { title: "Bob household", visibility: "household" });
    const pie = await createRecipeForFour(carol, { title: "Carol public", visibility: "public" });
    await createRecipeForFour(carol, { title: "Carol not saved", visibility: "public" });
    await request(app, `/api/v1/recipes/${pie.id}/save`, { method: "PUT", cookie: bob.cookie });
    await newRule(alice, rule(slots.dinner));
    for (const member of [alice, bob]) {
      const found = await matches(member, friday, slots.dinner);
      expect(titlesOf(found).sort()).toEqual(["Bob household", "Carol public"]);
      expect(found.total).toBe(2);
      // Each of them can be planned
      for (const match of found.matches) await putEntry(member, "2026-12-28", slots.lunch, { recipeId: match.recipe.id });
    }
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, carol.id)).run();
    expect(titlesOf(await matches(alice, friday, slots.dinner))).toEqual(["Bob household"]);
  });

  it("holds exactly what filling the slot picks from", async () => {
    const { alice } = await setup();
    const slots = await planOf(alice);
    for (const title of ["A", "B", "C", "D"]) await createRecipeForFour(alice, { title, cookingTime: title === "D" ? 7200 : 600 });
    await newRule(alice, rule(slots.dinner, { maxTotalMinutes: 30 }));
    const picked = new Set<string>();
    for (let round = 0; round < 40; round += 1) {
      const result = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: friday, to: friday, regenerate: true });
      picked.add(result.entries.find((entry) => entry.date === friday)!.title);
    }
    await ok(alice, `/entries/${(await entriesOf(alice, friday, friday))[0].id}`, "DELETE");
    expect(titlesOf(await matches(alice, friday, slots.dinner)).sort()).toEqual([...picked].sort());
  });
});

describe("entries", () => {
  it("shows the chosen part of the recipe's cover", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const recipe = await createRecipeForFour(alice, { title: "Lentil soup" });
    expect((await uploadPicture(app, alice, `/recipes/${recipe.id}/cover`, await photoWithGps())).status).toBe(200);
    expect((await call(app, alice, `/recipes/${recipe.id}/cover/position`, { method: "PUT", body: { x: 30, y: 70 } })).status).toBe(200);
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: recipe.id });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16"))[0].recipe).toMatchObject({ hasCover: true, coverPosition: { x: 30, y: 70 } });
  });

  it("plans a recipe with servings and a note, and a manual text", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const recipe = await createRecipeForFour(alice, { title: "Lentil soup", prepTime: 600, cookingTime: 1200, difficulty: 2 });
    const planned = await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: recipe.id, servings: 6, note: "for guests" });
    const text = await putEntry(alice, "2026-12-16", slots.lunch, { title: "Leftovers" });
    expect(planned).toMatchObject({ title: "Lentil soup", recipeId: recipe.id, available: true, servings: 6, note: "for guests", source: { type: "manual", ruleId: null }, addedBy: { userId: alice.id } });
    expect(planned.recipe).toMatchObject({ title: "Lentil soup", totalTime: 1800, difficulty: 2, servings: 4, hasCover: false });
    expect(text).toMatchObject({ title: "Leftovers", recipeId: null, available: true, recipe: null, servings: null });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16")).map((entry) => entry.title)).toEqual(["Leftovers", "Lentil soup"]);
  });

  it("sends the recipe's category ids with the entry, in a list view too", async () => {
    const { admin, alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await newCategory(admin, "Soup");
    const recipe = await createRecipeForFour(alice, { title: "Lentil soup", categoryIds: [soup.id] });
    const plain = await createRecipeForFour(alice, { title: "Toast" });
    const planned = await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: recipe.id });
    const other = await putEntry(alice, "2026-12-16", slots.lunch, { recipeId: plain.id });
    expect(planned.recipe?.categoryIds).toEqual([soup.id]);
    expect(other.recipe?.categoryIds).toEqual([]);
    const listed = await entriesOf(alice, "2026-12-16", "2026-12-16");
    expect(listed.map((entry) => entry.recipe?.categoryIds)).toEqual([[], [soup.id]]);
  });

  it("replaces what a slot holds", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await putEntry(alice, "2026-12-16", slots.dinner, { title: "Soup" });
    await putEntry(alice, "2026-12-16", slots.dinner, { title: "Pizza" });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16")).map((entry) => entry.title)).toEqual(["Pizza"]);
  });

  it("answers 400 for bad bodies and 404 for unknown recipes", async () => {
    const { alice, bob } = await setup();
    const slots = await slotIds(alice);
    const secret = await createRecipeForFour(bob, { visibility: "private" });
    for (const body of [{ date: "2026-12-16", slotId: slots.dinner }, { date: "2026-12-16", slotId: slots.dinner, title: "x", recipeId: "r" }, { date: "16.12.2026", slotId: slots.dinner, title: "x" }, { date: "2026-12-16", slotId: "nope", title: "x" }]) {
      expect((await callMealPlan(alice, "/entries", "POST", body)).status).toBe(400);
    }
    expect((await callMealPlan(alice, "/entries", "POST", { date: "2026-12-16", slotId: slots.dinner, recipeId: secret.id })).status).toBe(404);
    expect((await callMealPlan(alice, "/entries", "POST", { date: "2026-12-16", slotId: slots.dinner, recipeId: "missing" })).status).toBe(404);
  });

  it("edits servings and note, and swaps the recipe", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Soup" });
    const bread = await createRecipeForFour(alice, { title: "Bread" });
    const entry = await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: soup.id });
    const edited = await ok<MealPlanEntry>(alice, `/entries/${entry.id}`, "PATCH", { servings: 3, note: "less salt", recipeId: bread.id });
    expect(edited).toMatchObject({ id: entry.id, title: "Bread", recipeId: bread.id, servings: 3, note: "less salt" });
    expect(await ok<MealPlanEntry>(alice, `/entries/${entry.id}`, "PATCH", { title: "Takeaway", servings: null })).toMatchObject({ recipeId: null, title: "Takeaway", servings: null });
  });

  it("moves an entry to a free slot and leaves the old one empty for good", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const entry = await putEntry(alice, "2026-12-16", slots.dinner, { title: "Soup" });
    await ok(alice, `/entries/${entry.id}`, "PATCH", { date: "2026-12-17", slotId: slots.lunch });
    expect(await entriesOf(alice, "2026-12-16", "2026-12-17")).toMatchObject([{ id: entry.id, date: "2026-12-17", slotId: slots.lunch }]);
    // the old slot is marked as emptied, so a fill leaves it alone
    const marks = test.ctx.db.select().from(mealPlanEntries).where(eq(mealPlanEntries.cleared, true)).all();
    expect(marks.map((mark) => [mark.date, mark.slotId])).toEqual([["2026-12-16", slots.dinner]]);
  });

  it("swaps with the entry it is moved onto", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const first = await putEntry(alice, "2026-12-16", slots.dinner, { title: "Soup" });
    const second = await putEntry(alice, "2026-12-17", slots.dinner, { title: "Pizza" });
    await ok(alice, `/entries/${first.id}`, "PATCH", { date: "2026-12-17" });
    const entries = await entriesOf(alice, "2026-12-16", "2026-12-17");
    expect(entries.map((entry) => [entry.date, entry.title, entry.id])).toEqual([["2026-12-16", "Pizza", second.id], ["2026-12-17", "Soup", first.id]]);
  });

  it("clears a slot, shows nothing there and tolerates a second clear", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const entry = await putEntry(alice, "2026-12-16", slots.dinner, { title: "Soup" });
    expect((await callMealPlan(alice, `/entries/${entry.id}`, "DELETE")).status).toBe(204);
    expect((await callMealPlan(alice, `/entries/${entry.id}`, "DELETE")).status).toBe(204);
    expect(await entriesOf(alice, "2026-12-16", "2026-12-16")).toEqual([]);
    expect((await callMealPlan(alice, `/entries/${entry.id}`, "PATCH", { note: "x" })).status).toBe(404);
    // a new entry can go there again
    await putEntry(alice, "2026-12-16", slots.dinner, { title: "Pizza" });
    expect(await entriesOf(alice, "2026-12-16", "2026-12-16")).toHaveLength(1);
  });
});

describe("range queries", () => {
  it("returns week and month ranges, also across month and year ends, in date and slot order", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    for (const [date, slot] of [["2026-12-30", "dinner"], ["2026-12-31", "breakfast"], ["2027-01-01", "lunch"], ["2027-01-01", "breakfast"], ["2027-02-01", "dinner"]] as const) {
      await putEntry(alice, date, slots[slot], { title: `${date} ${slot}` });
    }
    expect((await entriesOf(alice, "2026-12-28", "2027-01-03")).map((entry) => entry.title)).toEqual(["2026-12-30 dinner", "2026-12-31 breakfast", "2027-01-01 breakfast", "2027-01-01 lunch"]);
    expect(await entriesOf(alice, "2027-01-01", "2027-01-31")).toHaveLength(2);
    expect(await entriesOf(alice, "2027-02-01", "2027-02-01")).toHaveLength(1);
    expect((await view(alice, "2026-12-28", "2027-01-03")).from).toBe("2026-12-28");
  });

  it("rejects missing, reversed, invalid and oversized ranges", async () => {
    const { alice } = await setup();
    for (const query of ["", "?from=2026-12-01", "?from=2026-12-10&to=2026-12-01", "?from=2026-02-30&to=2026-03-02", "?from=2026-01-01&to=2026-12-31"]) {
      expect((await callMealPlan(alice, query)).status).toBe(400);
    }
  });
});

describe("rules", () => {
  it("creates, lists, replaces and deletes a rule and checks what it refers to", async () => {
    const { admin, alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await newCategory(admin, "Soup");
    const created = await newRule(alice, rule(slots.dinner, { name: "Soup night", weekdays: [3, 1], categoryIds: [soup.id], maxTotalMinutes: 30, noRepeatDays: 14 }));
    expect(created).toMatchObject({ name: "Soup night", weekdays: [1, 3], categoryIds: [soup.id], maxTotalMinutes: 30, noRepeatDays: 14, createdBy: alice.id, matchCount: 0, broken: false });
    const replaced = await ok<MealPlanRule>(alice, `/rules/${created.id}`, "PUT", rule(slots.lunch, { name: "Soup lunch" }));
    expect(replaced).toMatchObject({ id: created.id, name: "Soup lunch", slotIds: [slots.lunch], categoryIds: [], maxTotalMinutes: null });
    expect((await callMealPlan(alice, "/rules", "POST", rule("nope"))).status).toBe(400);
    expect((await callMealPlan(alice, "/rules", "POST", rule(slots.dinner, { categoryIds: ["nope"] }))).status).toBe(400);
    expect((await callMealPlan(alice, "/rules", "POST", rule(slots.dinner, { labelId: "nope" }))).status).toBe(400);
    expect((await callMealPlan(alice, `/rules/${created.id}`, "DELETE")).status).toBe(204);
    expect((await callMealPlan(alice, `/rules/${created.id}`, "DELETE")).status).toBe(404);
  });

  it("counts the matching recipes and previews filters", async () => {
    const { admin, alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await newCategory(admin, "Soup");
    await createRecipeForFour(alice, { title: "Quick soup", categoryIds: [soup.id], cookingTime: 600 });
    await createRecipeForFour(alice, { title: "Slow soup", categoryIds: [soup.id], cookingTime: 7200 });
    await createRecipeForFour(alice, { title: "Cake" });
    const body = rule(slots.dinner, { categoryIds: [soup.id], maxTotalMinutes: 30 });
    expect(await ok(alice, "/rules/preview", "POST", body)).toEqual({ matchCount: 1 });
    expect(await ok(alice, "/rules/preview", "POST", { ...rule(slots.dinner), name: undefined })).toEqual({ matchCount: 3 });
    expect((await newRule(alice, body)).matchCount).toBe(1);
  });

  it("filters by the label of the household or only the rule creator's", async () => {
    const { admin, alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const label = (await jsonOf(await request(app, "/api/v1/admin/labels", { method: "POST", body: { text: "Try", color: "coral", icon: "heart" }, cookie: admin.cookie }))) as { id: string };
    const recipe = await createRecipeForFour(bob, { visibility: "household" });
    await request(app, `/api/v1/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [label.id] }, cookie: bob.cookie });
    const anyone = await newRule(alice, rule(slots.dinner, { labelId: label.id }));
    const mine = await newRule(alice, rule(slots.dinner, { labelId: label.id, labelScope: "mine" }));
    const theirs = await newRule(bob, rule(slots.dinner, { labelId: label.id, labelScope: "mine" }));
    expect([anyone.matchCount, mine.matchCount, theirs.matchCount]).toEqual([1, 0, 1]);
  });

  it("previews another member's \"only mine\" rule with its creator's labels and names the creator", async () => {
    const { admin, alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const label = (await jsonOf(await request(app, "/api/v1/admin/labels", { method: "POST", body: { text: "Try", color: "coral", icon: "heart" }, cookie: admin.cookie }))) as { id: string };
    const recipe = await createRecipeForFour(bob, { visibility: "household" });
    await request(app, `/api/v1/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [label.id] }, cookie: bob.cookie });
    const body = rule(slots.dinner, { labelId: label.id, labelScope: "mine" });
    const annas = await newRule(alice, body);
    expect(annas.createdByName).toEqual(expect.any(String));
    expect(annas.createdByName).not.toBe("");
    // Without the rule id the preview counts the viewer's labels; with it, the creator's, as the fill does
    expect(await ok(bob, "/rules/preview", "POST", body)).toEqual({ matchCount: 1 });
    expect(await ok(bob, "/rules/preview", "POST", { ...body, ruleId: annas.id })).toEqual({ matchCount: 0 });
    expect((await callMealPlan(bob, "/rules/preview", "POST", { ...body, ruleId: "missing" })).status).toBe(404);
  });

  describe("when a member goes", () => {
    async function twoRules() {
      const { admin, alice, bob } = await setup();
      createHousehold(test.ctx, [alice, bob]);
      const slots = await slotIds(alice);
      const label = (await jsonOf(await request(app, "/api/v1/admin/labels", { method: "POST", body: { text: "Try", color: "coral", icon: "heart" }, cookie: admin.cookie }))) as { id: string };
      const bobs = await newRule(bob, rule(slots.dinner, { labelId: label.id, labelScope: "mine" }));
      const annas = await newRule(alice, rule(slots.dinner, { labelId: label.id, labelScope: "mine" }));
      const scopes = () => Object.fromEntries(test.ctx.db.select().from(mealPlanRules).all().filter((row) => [bobs.id, annas.id].includes(row.id)).map((row) => [row.id, row.labelScope]));
      return { alice, bob, bobs, annas, scopes };
    }

    it("lets their \"only mine\" rules count anyone's labels once they leave", async () => {
      const { bob, bobs, annas, scopes } = await twoRules();
      expect((await request(app, "/api/v1/household/leave", { method: "POST", cookie: bob.cookie })).status).toBe(204);
      expect(scopes()).toEqual({ [bobs.id]: "household", [annas.id]: "mine" });
    });

    it("does the same when their account is deleted", async () => {
      const { bob, bobs, annas, scopes } = await twoRules();
      await deleteAccount(test.ctx, bob.id);
      expect(scopes()).toEqual({ [bobs.id]: "household", [annas.id]: "mine" });
    });
  });

  it("flags a rule whose category was deleted and lets it match nothing", async () => {
    const { admin, alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await newCategory(admin, "Soup");
    const pasta = await newCategory(admin, "Pasta");
    await createRecipeForFour(alice, { categoryIds: [soup.id] });
    const only = await newRule(alice, rule(slots.dinner, { categoryIds: [soup.id] }));
    const both = await newRule(alice, rule(slots.dinner, { categoryIds: [soup.id, pasta.id] }));
    await request(app, `/api/v1/admin/categories/${soup.id}`, { method: "DELETE", cookie: admin.cookie });
    const { rules } = await ok<{ rules: MealPlanRule[] }>(alice, "/rules");
    expect(rules.find((entry) => entry.id === only.id)).toMatchObject({ broken: true, matchCount: 0 });
    expect(rules.find((entry) => entry.id === both.id)).toMatchObject({ broken: true, categoryIds: [soup.id, pasta.id] });
    const fill = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-14" });
    expect(fill.entries).toEqual([]);
  });
});

describe("filling", () => {
  it("fills a range from the rules, names the rule, and leaves manual entries alone", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice, { title: "Soup" });
    await createRecipeForFour(alice, { title: "Pizza" });
    await newRule(alice, rule(slots.dinner, { name: "Dinners" }));
    const manual = await putEntry(alice, "2026-12-15", slots.dinner, { title: "Restaurant" });
    const result = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16" });
    expect(result.filled).toBe(2);
    expect(result.entries.map((entry) => [entry.date, entry.source.type])).toEqual([["2026-12-14", "rule"], ["2026-12-15", "manual"], ["2026-12-16", "rule"]]);
    expect(result.entries[0].source).toMatchObject({ ruleName: "Dinners" });
    expect(result.entries[1].id).toBe(manual.id);
    expect(result.entries[0].addedBy).toBeNull();
    expect(result.plan.version).toBeGreaterThan(0);
  });

  it("is idempotent, and fills a cleared slot again", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await newRule(alice, rule(slots.dinner));
    const first = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16" });
    const again = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16" });
    expect([first.filled, again.filled]).toEqual([3, 0]);
    expect(again.entries.map((entry) => entry.id)).toEqual(first.entries.map((entry) => entry.id));
    await ok(alice, `/entries/${first.entries[1].id}`, "DELETE");
    const refilled = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16" });
    expect(refilled.filled).toBe(1);
    expect(refilled.entries).toHaveLength(3);
  });

  it("regenerates what rules filled and the emptied slots, but never manual entries", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await newRule(alice, rule(slots.dinner));
    const manual = await putEntry(alice, "2026-12-14", slots.dinner, { title: "Restaurant" });
    const first = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16" });
    await ok(alice, `/entries/${first.entries[2].id}`, "DELETE");
    const second = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-16", regenerate: true });
    expect(second.filled).toBe(2);
    expect(second.entries).toHaveLength(3);
    expect(second.entries[0].id).toBe(manual.id);
    expect(second.entries[1].id).not.toBe(first.entries[1].id);
  });

  it("keeps rule picks someone edited or moved when regenerating, and re-rolled ones count as untouched", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await createRecipeForFour(alice, { title: "Soup" });
    await newRule(alice, rule(slots.dinner));
    const first = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-17" });
    const [edited, moved, rerolled, untouched] = first.entries;
    await ok(alice, `/entries/${edited.id}`, "PATCH", { servings: 6 });
    await ok(alice, `/entries/${moved.id}`, "PATCH", { slotId: slots.lunch });
    await ok(alice, `/entries/${rerolled.id}`, "PATCH", { note: "Double it" });
    await ok(alice, `/entries/${rerolled.id}/reroll`, "POST");
    const second = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-17", regenerate: true });
    const ids = second.entries.map((entry) => entry.id);
    expect(ids).toContain(edited.id);
    expect(ids).toContain(moved.id);
    expect(ids).not.toContain(rerolled.id);
    expect(ids).not.toContain(untouched.id);
    expect(second.entries.find((entry) => entry.id === edited.id)?.servings).toBe(6);
    expect(second.entries.find((entry) => entry.id === moved.id)?.slotId).toBe(slots.lunch);
  });

  it("fills today and the next days by default, as many as the plan looks ahead", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await newRule(alice, rule(slots.dinner));
    await ok(alice, "/settings", "PATCH", { fillDays: 3 });
    const result = await ok<MealPlanFillResult>(alice, "/fill", "POST");
    expect(result.filled).toBe(3);
    expect(result.entries[0].date).toBe(result.plan.today);
  });

  it("only draws from recipes the plan may see: not other people's private or unsaved ones", async () => {
    const { alice, bob } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(bob, { title: "Bob's private", visibility: "private" });
    await createRecipeForFour(bob, { title: "Bob's household", visibility: "household" });
    const pub = await createRecipeForFour(bob, { title: "Bob's public", visibility: "public" });
    await createRecipeForFour(alice, { title: "Mine" });
    await newRule(alice, rule(slots.dinner));
    expect((await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-14" })).entries.map((entry) => entry.title)).toEqual(["Mine"]);
    // saving the public recipe adds it to the pool
    await request(app, `/api/v1/recipes/${pub.id}/save`, { method: "PUT", cookie: alice.cookie });
    expect(await ok(alice, "/rules/preview", "POST", rule(slots.dinner))).toEqual({ matchCount: 2 });
  });

  it("re-rolls an entry to another recipe of the rule's pool, or answers 409", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Soup" });
    await newRule(alice, rule(slots.dinner, { name: "Dinners" }));
    const entry = await putEntry(alice, "2026-12-14", slots.dinner, { recipeId: soup.id, servings: 2 });
    expect((await callMealPlan(alice, `/entries/${entry.id}/reroll`, "POST")).status).toBe(409);
    await createRecipeForFour(alice, { title: "Pizza" });
    const rolled = await ok<MealPlanEntry>(alice, `/entries/${entry.id}/reroll`, "POST");
    expect(rolled).toMatchObject({ id: entry.id, title: "Pizza", servings: null, source: { type: "rule", ruleName: "Dinners" } });
  });

  it("rejects a bad range", async () => {
    const { alice } = await setup();
    for (const body of [{ from: "2026-12-14" }, { from: "2026-12-16", to: "2026-12-14" }, { from: "2026-01-01", to: "2026-12-31" }]) {
      expect((await callMealPlan(alice, "/fill", "POST", body)).status).toBe(400);
    }
  });
});

describe("the daily fill", () => {
  async function planWithRule(user: TestUser) {
    const slots = await slotIds(user);
    await createRecipeForFour(user, { title: "Soup", visibility: "household" });
    await createRecipeForFour(user, { title: "Pizza", visibility: "household" });
    await newRule(user, rule(slots.dinner));
    return slots;
  }

  it("does not plan the public recipes of a banned household member, which nobody can open", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    await createRecipeForFour(bob, { title: "Bob public", visibility: "public" });
    await newRule(alice, rule(slots.dinner));
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, bob.id)).run();
    runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1));
    expect(await entriesOf(alice, "2026-12-16", "2026-12-20")).toEqual([]);
  });

  it("fills the next days once a day, without overwriting, and again on the next day", async () => {
    const { alice } = await setup();
    const slots = await planWithRule(alice);
    await ok(alice, "/settings", "PATCH", { fillDays: 3 });
    const manual = await putEntry(alice, "2026-12-17", slots.dinner, { title: "Restaurant" });
    const noon = new Date("2026-12-16T12:00:00Z");
    expect(runDailyFill(test.ctx, noon, createRandom(1))).toBe(1);
    expect((await entriesOf(alice, "2026-12-16", "2026-12-20")).map((entry) => [entry.date, entry.title === "Restaurant"])).toEqual([["2026-12-16", false], ["2026-12-17", true], ["2026-12-18", false]]);
    // later the same day: nothing, even after someone emptied a slot
    const [first] = await entriesOf(alice, "2026-12-16", "2026-12-16");
    await ok(alice, `/entries/${first.id}`, "DELETE");
    expect(runDailyFill(test.ctx, new Date("2026-12-16T22:00:00Z"), createRandom(2))).toBe(0);
    expect(await entriesOf(alice, "2026-12-16", "2026-12-16")).toEqual([]);
    // the next day adds the new day at the end
    expect(runDailyFill(test.ctx, new Date("2026-12-17T01:00:00Z"), createRandom(3))).toBe(1);
    expect((await entriesOf(alice, "2026-12-17", "2026-12-20")).map((entry) => entry.date)).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
    expect((await entriesOf(alice, "2026-12-17", "2026-12-17"))[0].id).toBe(manual.id);
  });

  it("leaves a slot someone cleared empty the next night", async () => {
    const { alice } = await setup();
    await planWithRule(alice);
    await ok(alice, "/settings", "PATCH", { fillDays: 2 });
    runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1));
    const [, tomorrow] = await entriesOf(alice, "2026-12-16", "2026-12-18");
    await ok(alice, `/entries/${tomorrow.id}`, "DELETE");
    runDailyFill(test.ctx, new Date("2026-12-17T12:00:00Z"), createRandom(2));
    expect((await entriesOf(alice, "2026-12-16", "2026-12-18")).map((entry) => entry.date)).toEqual(["2026-12-16", "2026-12-18"]);
  });

  it("uses the plan's time zone to decide what today is", async () => {
    const { alice } = await setup();
    await planWithRule(alice);
    await ok(alice, "/settings", "PATCH", { fillDays: 1 });
    test.ctx.db.update(userTable).set({ timezone: "Pacific/Kiritimati" }).where(eq(userTable.id, alice.id)).run();
    // 12:00 UTC on the 16th is already the 17th, 02:00, on Kiritimati (UTC+14)
    runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1));
    expect((await entriesOf(alice, "2026-12-15", "2026-12-18")).map((entry) => entry.date)).toEqual(["2026-12-17"]);
    // for the same instant UTC users are still on the 16th
    const bob = await createTestUser(test.ctx);
    await planWithRule(bob);
    await ok(bob, "/settings", "PATCH", { fillDays: 1 });
    runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1));
    expect((await entriesOf(bob, "2026-12-15", "2026-12-18")).map((entry) => entry.date)).toEqual(["2026-12-16"]);
  });

  it("uses the manager's time zone for a household's plan, not another member's", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    test.ctx.db.update(userTable).set({ timezone: "Pacific/Kiritimati" }).where(eq(userTable.id, alice.id)).run();
    test.ctx.db.update(userTable).set({ timezone: "Pacific/Pago_Pago" }).where(eq(userTable.id, bob.id)).run();
    await planWithRule(alice);
    await ok(alice, "/settings", "PATCH", { fillDays: 1 });
    runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1));
    expect((await entriesOf(bob, "2026-12-15", "2026-12-18")).map((entry) => entry.date)).toEqual(["2026-12-17"]);
  });

  it("keeps filling the other plans when one plan fails", async () => {
    const { alice, bob } = await setup();
    const broken = await planWithRule(alice);
    await planWithRule(bob);
    test.ctx.db.$client.run("UPDATE meal_plan_rules SET weekdays = 'not json' WHERE slot_ids LIKE ?", [`%${broken.dinner}%`]);
    expect(runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1))).toBe(1);
    const failures = test.logs.filter((entry) => entry.level === "error");
    expect(failures).toEqual([expect.objectContaining({ area: "meal_plan", message: "Daily meal plan fill failed for a plan" })]);
    expect(failures[0]!.fields).toMatchObject({ planId: expect.any(String), error: { message: expect.any(String) } });
    expect((await entriesOf(bob, "2026-12-16", "2026-12-16")).length).toBe(1);
  });

  it("leaves a user's own plan alone while they are in a household", async () => {
    const { alice, bob } = await setup();
    await planWithRule(alice);
    createHousehold(test.ctx, [alice, bob]);
    expect(runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1))).toBe(0);
    leaveHousehold(test.ctx, alice);
    expect(runDailyFill(test.ctx, new Date("2026-12-16T12:00:00Z"), createRandom(1))).toBe(1);
  });

  describe("on the days the clocks change in Europe/Berlin", () => {
    async function berlinPlan() {
      const { alice } = await setup();
      await planWithRule(alice);
      await ok(alice, "/settings", "PATCH", { fillDays: 1 });
      test.ctx.db.update(userTable).set({ timezone: "Europe/Berlin" }).where(eq(userTable.id, alice.id)).run();
      return alice;
    }
    const fillAt = (instant: string) => runDailyFill(test.ctx, new Date(instant), createRandom(1));
    const filledDays = async (user: TestUser, from: string, to: string) => (await entriesOf(user, from, to)).map((entry) => entry.date);

    it("fills each day once on the 23 hour day of spring (2026-03-29)", async () => {
      const alice = await berlinPlan();
      // 23:30 on the 28th (CET), then 00:30 on the 29th, 23:30 on the 29th (now CEST, UTC+2) and 00:30 on the 30th
      expect(fillAt("2026-03-28T22:30:00Z")).toBe(1);
      expect(fillAt("2026-03-28T23:30:00Z")).toBe(1);
      expect(fillAt("2026-03-29T21:30:00Z")).toBe(0);
      expect(fillAt("2026-03-29T22:30:00Z")).toBe(1);
      expect(await filledDays(alice, "2026-03-27", "2026-03-31")).toEqual(["2026-03-28", "2026-03-29", "2026-03-30"]);
    });

    it("fills each day once on the 25 hour day of autumn (2026-10-25)", async () => {
      const alice = await berlinPlan();
      // 00:30 on the 25th (CEST), 23:30 on the 25th (now CET, UTC+1) and 00:30 on the 26th
      expect(fillAt("2026-10-24T22:30:00Z")).toBe(1);
      expect(fillAt("2026-10-25T00:30:00Z")).toBe(0);
      expect(fillAt("2026-10-25T22:30:00Z")).toBe(0);
      expect(fillAt("2026-10-25T23:30:00Z")).toBe(1);
      expect(await filledDays(alice, "2026-10-24", "2026-10-27")).toEqual(["2026-10-25", "2026-10-26"]);
    });

    it("tells today right around the changes, and the default range starts there", async () => {
      const alice = await berlinPlan();
      const todayAt = async (instant: string) => {
        setSystemTime(new Date(instant));
        return (await view(alice)).plan.today;
      };
      try {
        expect(await todayAt("2026-03-29T21:59:00Z")).toBe("2026-03-29");
        expect(await todayAt("2026-03-29T22:00:00Z")).toBe("2026-03-30");
        expect(await todayAt("2026-10-25T22:59:00Z")).toBe("2026-10-25");
        expect(await todayAt("2026-10-25T23:00:00Z")).toBe("2026-10-26");
        setSystemTime(new Date("2026-03-29T10:00:00Z"));
        const result = await ok<MealPlanFillResult>(alice, "/fill", "POST");
        expect(result.entries.map((entry) => entry.date)).toEqual(["2026-03-29"]);
      } finally {
        restoreClock();
      }
    });
  });
});

describe("adding a range to the shopping list", () => {
  const list = async (user: TestUser) => (await jsonOf(await request(app, "/api/v1/shopping-list", { cookie: user.cookie }))) as ShoppingList;

  it("adds each planned recipe scaled to its servings and merges equal ingredients", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice, { title: "Bread" });
    const cake = await createRecipeForFour(alice, { title: "Cake", amountsTo: { amount: 2, unit: "servings" }, ingredientCategories: [{ name: "", ingredients: [{ id: "f", name: "flour", amount: 100, unit: "g" }, { id: "e", name: "Egg", amount: 2, unit: "" }, { id: "blank", name: " ", amount: 0, unit: "" }] }] });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id, servings: 8 });
    await putEntry(alice, "2026-12-17", slots.dinner, { recipeId: cake.id });
    await putEntry(alice, "2026-12-18", slots.dinner, { recipeId: bread.id, servings: 2 });
    await putEntry(alice, "2026-12-30", slots.dinner, { recipeId: cake.id });
    const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-18" });
    expect(result.added).toEqual([
      { recipeId: bread.id, title: "Bread", servings: 10, amountMultiplier: 2.5, ingredientCount: 1 },
      { recipeId: cake.id, title: "Cake", servings: 2, amountMultiplier: 1, ingredientCount: 2 },
    ]);
    expect(result.skipped).toEqual([]);
    const onList = await list(alice);
    expect(onList.recipes.map((group) => [group.recipeTitle, group.amountMultiplier])).toEqual([["Bread", 2.5], ["Cake", 1]]);
    expect(mergeItems(onList).lines.find((line) => line.name.toLowerCase() === "flour")).toMatchObject({ amount: 600, unit: "g" });
  });

  it("adds the servings of a second range to the recipe already on the list, unticking what scales", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice, { ingredientCategories: [{ name: "", ingredients: [{ id: "flour", name: "Flour", amount: 200, unit: "g" }, { id: "pan", name: "Pan", amount: 1, unit: "", scales: false }] }] });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    await putEntry(alice, "2026-12-23", slots.dinner, { recipeId: bread.id, servings: 2 });
    await ok(alice, "/shopping-list", "POST", { from: "2026-12-14", to: "2026-12-20" });
    const first = await list(alice);
    const ids = first.recipes[0].items.map((item) => item.id);
    await request(app, "/api/v1/shopping-list/items/check", { method: "POST", cookie: alice.cookie, body: { ids, checked: true } });
    const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-21", to: "2026-12-27" });
    expect(result.added).toEqual([expect.objectContaining({ recipeId: bread.id, servings: 2, amountMultiplier: 0.5 })]);
    const onList = await list(alice);
    expect(onList.recipes).toHaveLength(1);
    expect(onList.recipes[0]).toMatchObject({ id: first.recipes[0].id, amountMultiplier: 1.5 });
    expect(onList.recipes[0].items.map((item) => [item.name, item.checked])).toEqual([["Flour", false], ["Pan", true]]);
  });

  it("counts a meal once when the ranges overlap and keeps what was bought ticked", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice, { ingredientCategories: [{ name: "", ingredients: [{ id: "flour", name: "Flour", amount: 200, unit: "g" }] }] });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    await putEntry(alice, "2026-12-18", slots.dinner, { recipeId: bread.id });
    await ok(alice, "/shopping-list", "POST", { from: "2026-12-14", to: "2026-12-17" });
    const first = await list(alice);
    await request(app, "/api/v1/shopping-list/items/check", { method: "POST", cookie: alice.cookie, body: { ids: first.recipes[0].items.map((item) => item.id), checked: true } });

    const again = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-14", to: "2026-12-17" });
    expect(again.added).toEqual([]);
    expect(again.skipped).toEqual([expect.objectContaining({ date: "2026-12-16", reason: "counted" })]);
    expect((await list(alice)).recipes[0].items.map((item) => item.checked)).toEqual([true]);

    const overlap = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-20" });
    expect(overlap.added).toEqual([expect.objectContaining({ recipeId: bread.id, servings: 4, amountMultiplier: 1 })]);
    expect(overlap.skipped).toEqual([expect.objectContaining({ date: "2026-12-16", reason: "counted" })]);
    const onList = await list(alice);
    expect(onList.recipes[0]).toMatchObject({ amountMultiplier: 2 });
    expect(onList.recipes[0]).not.toHaveProperty("planEntryIds");
  });

  const removals: [string, (list: ShoppingList) => { path: string; method: string }][] = [
    ["removed", (list) => ({ path: `/recipes/${list.recipes[0].id}`, method: "DELETE" })],
    ["cleared with the checked items", () => ({ path: "/clear-checked", method: "POST" })],
    ["cleared with the whole list", () => ({ path: "/clear", method: "POST" })],
  ];

  it.each(removals)("still counts a meal once after its recipe was %s and put back with undo", async (_name, remove) => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice);
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    const week = { from: "2026-12-14", to: "2026-12-20" };
    const first = await ok<PlanToListResult>(alice, "/shopping-list", "POST", week);
    await request(app, "/api/v1/shopping-list/items/check", { method: "POST", cookie: alice.cookie, body: { ids: first.list.recipes[0].items.map((item) => item.id), checked: true } });

    const { path, method } = remove(first.list);
    const removal = (await jsonOf(await request(app, `/api/v1/shopping-list${path}`, { method, cookie: alice.cookie }))) as ShoppingRemoval;
    expect(removal.list.recipes).toEqual([]);
    const restore = await request(app, "/api/v1/shopping-list/restore", { method: "POST", cookie: alice.cookie, body: { removed: removal.removed } });
    expect(restore.status).toBe(200);

    const again = await ok<PlanToListResult>(alice, "/shopping-list", "POST", week);
    expect(again.added).toEqual([]);
    expect(again.skipped).toEqual([expect.objectContaining({ date: "2026-12-16", reason: "counted" })]);
    expect((await list(alice)).recipes.map((group) => group.amountMultiplier)).toEqual([1]);
  });

  it("still counts a meal once after the servings of its recipe were updated from the recipe page", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice);
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    const week = { from: "2026-12-14", to: "2026-12-20" };
    await ok(alice, "/shopping-list", "POST", week);
    const update = await request(app, "/api/v1/shopping-list/recipes", { method: "POST", cookie: alice.cookie, body: { recipeId: bread.id, amountMultiplier: 2 } });
    expect(update.status).toBeLessThan(300);

    const again = await ok<PlanToListResult>(alice, "/shopping-list", "POST", week);
    expect(again.added).toEqual([]);
    expect(again.skipped).toEqual([expect.objectContaining({ date: "2026-12-16", reason: "counted" })]);
    expect((await list(alice)).recipes.map((group) => group.amountMultiplier)).toEqual([2]);
  });

  it("adds a recipe written without servings as it is", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Soup", amountsTo: { amount: 0, unit: "servings" } });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: soup.id });
    const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-16" });
    expect(result.added).toEqual([expect.objectContaining({ recipeId: soup.id, amountMultiplier: 1 })]);
    expect((await list(alice)).recipes.map((group) => group.amountMultiplier)).toEqual([1]);
  });

  it("takes servings per recipe from the request when given", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice);
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-16", servings: [{ recipeId: bread.id, servings: 2 }] });
    expect(result.added[0]).toMatchObject({ servings: 2, amountMultiplier: 0.5 });
  });

  describe("with a servings number for a recipe that is partly on the list", () => {
    const monday = { from: "2026-12-14", to: "2026-12-14" };
    const week = { from: "2026-12-14", to: "2026-12-20" };

    /** Bread for four on Monday and Thursday, Monday already on the list and bought */
    async function mondayOnList() {
      const { alice } = await setup();
      const slots = await slotIds(alice);
      const bread = await createRecipeForFour(alice);
      await putEntry(alice, "2026-12-14", slots.dinner, { recipeId: bread.id });
      await putEntry(alice, "2026-12-17", slots.dinner, { recipeId: bread.id });
      const first = await ok<PlanToListResult>(alice, "/shopping-list", "POST", monday);
      await request(app, "/api/v1/shopping-list/items/check", { method: "POST", cookie: alice.cookie, body: { ids: first.list.recipes[0].items.map((item) => item.id), checked: true } });
      return { alice, bread };
    }

    const servingsOnList = async (user: TestUser) => (await list(user)).recipes.map((group) => group.amountMultiplier * group.amountsTo.amount);

    it.each([
      ["left alone", undefined, 4, 8],
      ["lowered", 6, 2, 6],
      ["raised", 10, 6, 10],
    ])("takes a number that is %s as the total for the range and adds what the list lacks of it", async (_name, total, addedServings, onList) => {
      const { alice, bread } = await mondayOnList();
      const servings = total === undefined ? [] : [{ recipeId: bread.id, servings: total }];
      const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { ...week, servings });
      expect(result.added).toEqual([expect.objectContaining({ recipeId: bread.id, servings: addedServings, amountMultiplier: addedServings / 4 })]);
      expect(result.skipped).toEqual([expect.objectContaining({ date: "2026-12-14", reason: "counted" })]);
      expect(await servingsOnList(alice)).toEqual([onList]);

      const again = await ok<PlanToListResult>(alice, "/shopping-list", "POST", week);
      expect(again.added).toEqual([]);
      expect(await servingsOnList(alice)).toEqual([onList]);
    });

    it("adds nothing for a number the list already covers, and counts the other meals as on the list", async () => {
      const { alice, bread } = await mondayOnList();
      const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { ...week, servings: [{ recipeId: bread.id, servings: 3 }] });
      expect(result.added).toEqual([]);
      expect(result.skipped.map((entry) => [entry.date, entry.reason])).toEqual([["2026-12-14", "counted"], ["2026-12-17", "counted"]]);
      expect(await servingsOnList(alice)).toEqual([4]);
      expect((await list(alice)).recipes[0].items.map((item) => item.checked)).toEqual([true]);

      const again = await ok<PlanToListResult>(alice, "/shopping-list", "POST", week);
      expect(again.added).toEqual([]);
      expect(await servingsOnList(alice)).toEqual([4]);
    });

    it("adds the rest of a raised number when every meal of the range is on the list", async () => {
      const { alice, bread } = await mondayOnList();
      await ok(alice, "/shopping-list", "POST", week);
      const result = await ok<PlanToListResult>(alice, "/shopping-list", "POST", { ...week, servings: [{ recipeId: bread.id, servings: 10 }] });
      expect(result.added).toEqual([expect.objectContaining({ recipeId: bread.id, servings: 2, amountMultiplier: 0.5 })]);
      expect(await servingsOnList(alice)).toEqual([10]);
    });
  });

  it("skips manual texts and recipes that are gone or no longer readable, and changes nothing if none is left", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const gone = await createRecipeForFour(alice, { title: "Gone", visibility: "household" });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: gone.id });
    await putEntry(alice, "2026-12-16", slots.lunch, { title: "Leftovers" });
    await request(app, `/api/v1/recipes/${gone.id}`, { method: "DELETE", cookie: alice.cookie });
    const result = await ok<PlanToListResult>(bob, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-16" });
    expect(result.added).toEqual([]);
    expect(result.skipped.map((entry) => [entry.title, entry.reason])).toEqual([["Leftovers", "manual"], ["Gone", "unavailable"]]);
    expect(result.list.version).toBe(0);
  });

  it("goes to the household's list, and rejects a bad range", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const bread = await createRecipeForFour(alice, { visibility: "household" });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: bread.id });
    await ok(bob, "/shopping-list", "POST", { from: "2026-12-16", to: "2026-12-16" });
    expect((await list(alice)).recipes).toHaveLength(1);
    expect((await callMealPlan(alice, "/shopping-list", "POST", { from: "2026-12-17", to: "2026-12-16" })).status).toBe(400);
  });
});

describe("households", () => {
  it("shares one plan between the members and keeps the own plan while they are in it", async () => {
    const { alice, bob } = await setup();
    const own = (await view(alice)).plan;
    const slots = await slotIds(alice);
    await putEntry(alice, "2026-12-16", slots.dinner, { title: "Mine alone" });
    createHousehold(test.ctx, [alice, bob]);
    const shared = (await view(alice)).plan;
    expect(shared.id).not.toBe(own.id);
    expect(shared.household).toEqual({ id: "h", name: "Home", manager: { userId: alice.id, displayName: expect.any(String) } });
    expect((await view(bob)).plan.id).toBe(shared.id);
    expect(await entriesOf(alice, "2026-12-16", "2026-12-16")).toEqual([]);
    const sharedSlots = await slotIds(alice);
    await putEntry(bob, "2026-12-16", sharedSlots.dinner, { title: "Together" });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16")).map((entry) => [entry.title, entry.addedBy?.userId, entry.addedBy?.username])).toEqual([["Together", bob.id, bob.username]]);
    leaveHousehold(test.ctx, alice);
    expect((await view(alice)).plan.id).toBe(own.id);
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16")).map((entry) => entry.title)).toEqual(["Mine alone"]);
    expect((await entriesOf(bob, "2026-12-16", "2026-12-16")).map((entry) => entry.title)).toEqual(["Together"]);
  });

  it("names who picked the current recipe or text after a swap, but not after a servings change", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const soup = await createRecipeForFour(alice, { title: "Soup", visibility: "household" });
    const pasta = await createRecipeForFour(bob, { title: "Pasta", visibility: "household" });
    const entry = await putEntry(alice, "2026-12-14", slots.dinner, { recipeId: soup.id });
    expect((await ok<MealPlanEntry>(bob, `/entries/${entry.id}`, "PATCH", { servings: 3 })).addedBy?.userId).toBe(alice.id);
    expect((await ok<MealPlanEntry>(bob, `/entries/${entry.id}`, "PATCH", { recipeId: pasta.id })).addedBy?.userId).toBe(bob.id);
    expect((await ok<MealPlanEntry>(alice, `/entries/${entry.id}`, "PATCH", { title: "Leftovers" })).addedBy?.userId).toBe(alice.id);
    await newRule(alice, rule(slots.dinner));
    const [filled] = (await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-15", to: "2026-12-15" })).entries;
    expect(filled.addedBy).toBeNull();
    const swapped = await ok<MealPlanEntry>(bob, `/entries/${filled.id}`, "PATCH", { recipeId: pasta.id });
    expect(swapped).toMatchObject({ source: { type: "manual" }, addedBy: { userId: bob.id } });
  });

  it("only takes recipes every member can read", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const mine = await createRecipeForFour(alice, { visibility: "private" });
    const refused = await callMealPlan(alice, "/entries", "POST", { date: "2026-12-16", slotId: slots.dinner, recipeId: mine.id });
    expect(refused.status).toBe(400);
    expect(((await jsonOf(refused)) as { error: string }).error).toBe("recipe_not_shared");
    const shared = await createRecipeForFour(alice, { visibility: "household" });
    expect((await callMealPlan(bob, "/entries", "POST", { date: "2026-12-16", slotId: slots.dinner, recipeId: shared.id })).status).toBe(201);
  });

  it("keeps a household plan's pool to what members share, and the members' cooked history counts", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    await createRecipeForFour(alice, { title: "Private", visibility: "private" });
    const shared = await createRecipeForFour(bob, { title: "Shared", visibility: "household" });
    await newRule(alice, rule(slots.dinner, { notCookedDays: 30 }));
    const first = await ok<MealPlanFillResult>(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-14" });
    expect(first.entries.map((entry) => entry.title)).toEqual(["Shared"]);
    await request(app, `/api/v1/recipes/${shared.id}/cooked`, { method: "POST", body: {}, cookie: alice.cookie });
    const after = await ok<MealPlanFillResult>(bob, "/fill", "POST", { from: "2026-12-15", to: "2026-12-15" });
    expect(after.entries).toEqual([]);
  });

  it("removes the plan with the household and the own plan with the account", async () => {
    const { alice, bob } = await setup();
    await view(bob);
    createHousehold(test.ctx, [alice]);
    await view(alice);
    expect(test.ctx.db.select().from(mealPlans).all()).toHaveLength(2);
    await deleteAccount(test.ctx, alice.id);
    expect(test.ctx.db.select().from(mealPlans).all().map((plan) => plan.ownerId)).toEqual([bob.id]);
    expect(test.ctx.db.select().from(mealPlanSlots).all()).toHaveLength(3);
    await deleteAccount(test.ctx, bob.id);
    expect(test.ctx.db.select().from(mealPlans).all()).toEqual([]);
    expect(test.ctx.db.select().from(mealPlanEntries).all()).toEqual([]);
  });
});

describe("recipes that go away", () => {
  it("keeps the entry with its title, marked unavailable, and skips it when the recipe is no longer readable", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(alice);
    const recipe = await createRecipeForFour(alice, { title: "Soup", visibility: "household" });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: recipe.id });
    await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: { title: "Soup", language: "en", visibility: "private", amountsTo: { amount: 4, unit: "servings" } }, cookie: alice.cookie });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16"))[0]).toMatchObject({ available: true });
    const forBob = (await entriesOf(bob, "2026-12-16", "2026-12-16"))[0];
    expect(forBob).toMatchObject({ title: "Soup", recipeId: recipe.id, available: false, recipe: null });
    await request(app, `/api/v1/recipes/${recipe.id}`, { method: "DELETE", cookie: alice.cookie });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16"))[0]).toMatchObject({ title: "Soup", available: false, recipe: null });
  });

  it("shows the recipe's current title while it exists", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    const recipe = await createRecipeForFour(alice, { title: "Soup" });
    await putEntry(alice, "2026-12-16", slots.dinner, { recipeId: recipe.id });
    await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: { title: "Better soup", language: "en", amountsTo: { amount: 4, unit: "servings" } }, cookie: alice.cookie });
    expect((await entriesOf(alice, "2026-12-16", "2026-12-16"))[0].title).toBe("Better soup");
  });
});

describe("live events", () => {
  it("goes to the user's topic without a household, with the new version", async () => {
    const { alice, bob } = await setup();
    const slots = await slotIds(alice);
    const mine = listen(test.ctx, [userTopic(alice.id)]);
    const theirs = listen(test.ctx, [userTopic(bob.id)]);
    const entry = await putEntry(alice, "2026-12-16", slots.dinner, { title: "Soup" });
    await ok(alice, `/entries/${entry.id}`, "DELETE");
    expect(theirs).toEqual([]);
    expect(mine.map((event) => [event.type, event.payload])).toEqual([["changed", { resource: "mealPlan", version: 1 }], ["changed", { resource: "mealPlan", version: 2 }]]);
  });

  it("goes to the household topic for members, for every kind of change", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const slots = await slotIds(bob);
    const shared = listen(test.ctx, [householdTopic("h")]);
    const own = listen(test.ctx, [userTopic(alice.id), userTopic(bob.id)]);
    const entry = await putEntry(bob, "2026-12-16", slots.dinner, { title: "Soup" });
    await ok(alice, `/entries/${entry.id}`, "PATCH", { note: "x" });
    await ok(alice, "/slots", "PUT", { slots: [{ id: slots.dinner, name: "Supper" }] });
    await ok(alice, "/settings", "PATCH", { fillDays: 5 });
    const created = await newRule(alice, rule(slots.dinner));
    await ok(alice, `/rules/${created.id}`, "DELETE");
    expect(shared).toHaveLength(6);
    expect(shared.every((event) => event.topic === householdTopic("h") && event.type === "changed" && (event.payload as { resource: string }).resource === "mealPlan")).toBe(true);
    expect(own).toEqual([]);
  });

  it("announces a fill that created entries, and stays quiet when it did nothing", async () => {
    const { alice } = await setup();
    const slots = await slotIds(alice);
    await createRecipeForFour(alice);
    await newRule(alice, rule(slots.dinner));
    const events = listen(test.ctx, [userTopic(alice.id)]);
    await ok(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-14" });
    await ok(alice, "/fill", "POST", { from: "2026-12-14", to: "2026-12-14" });
    expect(events).toHaveLength(1);
  });
});

import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { FoodContent } from "@risu/shared/foods/contents";
import type { Household } from "@risu/shared/household";
import type { MealPlanEntry, MealPlanFillResult, MealPlanRule, MealPlanSuggestions, MealPlanView } from "@risu/shared/mealPlan";
import type { Recipe } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";
import { createApp } from "../app";
import { dietaryNeeds } from "../db/schema";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request, requestWithKey, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
import { listen } from "../test/liveHelpers";
import { restoreClock } from "../test/timing";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  test = createTestContext();
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { role: "admin" });
  alice = await createTestUser(test.ctx);
  bob = await createTestUser(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const path = "/me/dietary-needs";
const put = (user: TestUser | undefined, body: unknown) => call(app, user, path, { method: "PUT", body });
const get = async (user: TestUser) => (await jsonOf(await call(app, user, path))).dietaryNeeds;

async function ok<T>(user: TestUser, url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await call(app, user, url, { method, body });
  expect(response.status).toBeLessThan(300);
  return (await jsonOf(response)) as T;
}

const recipeWith = (user: TestUser, title: string, ...names: string[]) =>
  createRecipe(app, user, { title, visibility: "public", ingredientCategories: [{ name: "", ingredients: names.map((name, index) => ({ id: `i${index}`, name, amount: 200, unit: "g" })) }] });

describe("/api/v1/me/dietary-needs", () => {
  it("answers 401 to visitors", async () => {
    expect((await call(app, undefined, path)).status).toBe(401);
    expect((await put(undefined, { diet: "vegan" })).status).toBe(401);
  });

  it("leaves nothing out until set, and keeps no row once everything is taken back", async () => {
    expect(await get(alice)).toEqual({ diet: null, avoids: [] });
    expect((await jsonOf(await put(alice, { diet: "vegetarian", avoids: ["peanuts", "nuts", "nuts"] }))).dietaryNeeds).toEqual({ diet: "vegetarian", avoids: ["nuts", "peanuts"] });
    expect(await get(alice)).toEqual({ diet: "vegetarian", avoids: ["nuts", "peanuts"] });
    expect(await get(bob)).toEqual({ diet: null, avoids: [] });
    await put(alice, {});
    expect(await get(alice)).toEqual({ diet: null, avoids: [] });
    expect(test.ctx.db.select().from(dietaryNeeds).all()).toEqual([]);
  });

  it("refuses unknown diets, contents and fields, and keeps the old ones", async () => {
    await put(alice, { diet: "vegan" });
    for (const body of [{ diet: "carnivore" }, { avoids: ["cilantro"] }, { avoids: "nuts" }, { diet: "vegan", userId: bob.id }]) {
      expect((await put(alice, body)).status).toBe(400);
    }
    expect(await get(alice)).toEqual({ diet: "vegan", avoids: [] });
  });

  it("is seen by the household only, not in profiles or by admins", async () => {
    createHousehold(test.ctx, [alice, bob]);
    await put(alice, { diet: "pescetarian", avoids: ["sesame"] });
    const { household } = await ok<{ household: Household }>(bob, "/household");
    expect(Object.fromEntries(household.members.map(({ userId, dietaryNeeds: needs }) => [userId, needs]))).toEqual({
      [alice.id]: { diet: "pescetarian", avoids: ["sesame"] },
      [bob.id]: { diet: null, avoids: [] },
    });
    for (const [user, url] of [[alice, "/me"], [bob, `/users/by-username/${alice.username}/profile`], [admin, `/admin/users/${alice.id}`], [admin, "/admin/users"]] as const) {
      const text = JSON.stringify(await ok(user, url));
      expect(text).not.toContain("pescetarian");
      expect(text).not.toContain("sesame");
    }
  });

  it("goes with the account when it is deleted", async () => {
    await put(alice, { diet: "vegan" });
    expect((await request(app, "/api/v1/me/delete", { method: "POST", body: { password: testPassword }, cookie: alice.cookie })).status).toBe(204);
    expect(test.ctx.db.select().from(dietaryNeeds).all()).toEqual([]);
  });

  it("is reached by API keys with the profile scopes only", async () => {
    const withKey = (secret: string, method?: string, body?: unknown) => requestWithKey(app, secret, `/api/v1${path}`, { method, body });
    const reader = createApiKey(test.ctx.db, alice.id, { name: "Reader", scopes: ["profile:read"] }).secret;
    const recipes = createApiKey(test.ctx.db, alice.id, { name: "Recipes", scopes: ["recipes:read", "recipes:write"] }).secret;
    expect((await withKey(reader)).status).toBe(200);
    expect((await withKey(reader, "PUT", { diet: "vegan" })).status).toBe(403);
    expect((await withKey(recipes)).status).toBe(403);
  });

  it("shows what others in the household eat to keys that read the household or the plan", async () => {
    createHousehold(test.ctx, [alice, bob]);
    await put(bob, { diet: "vegan" });
    const withKey = async (url: string, scopes: ApiKeyScope[]) => requestWithKey(app, createApiKey(test.ctx.db, alice.id, { name: "Key", scopes }).secret, `/api/v1${url}`);
    const { household } = await jsonOf(await withKey("/household", ["household:read"])) as { household: Household };
    expect(household.members.find(({ userId }) => userId === bob.id)?.dietaryNeeds).toEqual({ diet: "vegan", avoids: [] });
    expect((await withKey("/household", ["recipes:read"])).status).toBe(403);
  });

  it("makes the person's own devices load recipes again, and nothing when it stays the same", async () => {
    const own = listen(test.ctx, [userTopic(alice.id)]);
    await put(alice, { diet: "vegan" });
    expect(own.map(({ payload }) => payload)).toEqual([{ resource: "recipe" }]);
    await put(alice, { diet: "vegan" });
    expect(own).toHaveLength(1);
  });

  it("tells the household's devices, and those that show the plan", async () => {
    createHousehold(test.ctx, [alice, bob]);
    await ok(alice, "/meal-plan?from=2026-12-14&to=2026-12-20");
    const household = listen(test.ctx, [householdTopic("h")]);
    const strangers = listen(test.ctx, [userTopic(admin.id)]);
    await put(alice, { diet: "vegan" });
    expect(household.map(({ payload }) => (payload as { resource: string }).resource)).toEqual(["household", "mealPlan"]);
    expect(strangers).toEqual([]);
  });
});

describe("what does not suit the viewer in a recipe", () => {
  const unsuitable = async (user: TestUser | undefined, id: string) => ((await jsonOf(await call(app, user, `/recipes/${id}`))) as Recipe).unsuitable;

  it("follows each viewer's own needs", async () => {
    const recipe = await recipeWith(alice, "Pasta", "Ground beef", "Parmesan");
    expect(await unsuitable(alice, recipe.id)).toEqual([]);
    await put(alice, { diet: "vegetarian" });
    await put(bob, { avoids: ["milk", "nuts"] });
    expect(await unsuitable(alice, recipe.id)).toEqual(["meat"]);
    expect(await unsuitable(bob, recipe.id)).toEqual(["milk"]);
  });

  it("is empty for visitors and for ingredients nobody knows", async () => {
    await put(alice, { diet: "vegan", avoids: ["nuts"] });
    const recipe = await recipeWith(alice, "Mystery", "Zorblax");
    expect(await unsuitable(alice, recipe.id)).toEqual([]);
    await ok(admin, "/admin/settings", "PATCH", { publicContent: true });
    expect(await unsuitable(undefined, (await recipeWith(alice, "Steak", "Beef")).id)).toEqual([]);
  });
});

describe("the meal plan", () => {
  const day = "2026-12-16";
  let dinner: string;

  beforeEach(async () => {
    createHousehold(test.ctx, [alice, bob]);
    dinner = (await ok<MealPlanView>(alice, `/meal-plan?from=${day}&to=${day}`)).plan.slots.at(-1)!.id;
  });

  afterEach(restoreClock);

  const newRule = (filters: Record<string, unknown> = {}) => ok<MealPlanRule>(alice, "/meal-plan/rules", "POST", { name: "Any", slotIds: [dinner], weekdays: [1, 2, 3, 4, 5, 6, 7], ...filters });
  const fill = () => ok<MealPlanFillResult>(alice, "/meal-plan/fill", "POST", { from: day, to: day }).then((result) => result.entries);
  const planned = () => ok<MealPlanView>(alice, `/meal-plan?from=${day}&to=${day}`).then((view) => view.entries);

  it("fills only with what suits every member, whoever fills it", async () => {
    await recipeWith(alice, "Steak", "Beef");
    await recipeWith(alice, "Satay", "Tofu", "Peanut butter");
    await recipeWith(alice, "Rice bowl", "Rice", "Zorblax");
    await put(alice, { diet: "vegetarian" });
    await put(bob, { avoids: ["peanuts"] });
    expect((await newRule()).matchCount).toBe(1);
    expect((await fill()).map((entry) => entry.title)).toEqual(["Rice bowl"]);
  });

  it("adds a rule's own diet and contents to them", async () => {
    await recipeWith(alice, "Omelette", "Eggs");
    await recipeWith(alice, "Gratin", "Potatoes", "Milk");
    await recipeWith(alice, "Rice bowl", "Rice");
    await put(bob, { avoids: ["egg"] });
    const preview = (filters: Record<string, unknown>) => ok<{ matchCount: number }>(alice, "/meal-plan/rules/preview", "POST", { slotIds: [dinner], weekdays: [1], ...filters }).then((result) => result.matchCount);
    expect(await preview({})).toBe(2);
    expect(await preview({ avoids: ["milk"] })).toBe(1);
    expect(await preview({ diet: "vegan" })).toBe(1);
    expect(await preview({ ignoreDietaryNeeds: true })).toBe(3);
    expect(await preview({ ignoreDietaryNeeds: true, avoids: ["milk"] })).toBe(2);
    expect(await newRule({ diet: "vegan", avoids: ["milk", "nuts", "milk"], ignoreDietaryNeeds: true })).toMatchObject({ diet: "vegan", avoids: ["nuts", "milk"], ignoreDietaryNeeds: true });
    expect((await call(app, alice, "/meal-plan/rules", { method: "POST", body: { name: "x", slotIds: [dinner], weekdays: [1], diet: "carnivore" } })).status).toBe(400);
  });

  it("names whom a meal added by hand does not suit, also after they change their needs", async () => {
    const steak = await recipeWith(alice, "Surf and turf", "Beef", "Salmon");
    const entry = await ok<MealPlanEntry>(alice, "/meal-plan/entries", "POST", { date: day, slotId: dinner, recipeId: steak.id });
    expect(entry.unsuitableFor).toEqual([]);
    await put(bob, { diet: "vegetarian" });
    const contents: FoodContent[] = ["meat", "fish"];
    expect((await planned())[0].unsuitableFor).toEqual([{ userId: bob.id, displayName: expect.any(String), contents: expect.arrayContaining(contents) }]);
    await put(alice, { diet: "pescetarian" });
    expect((await planned())[0].unsuitableFor.map((person) => [person.userId, person.contents.length])).toEqual([[alice.id, 1], [bob.id, 2]]);
  });

  it("does not name anyone for a pick of a rule that ignores dietary needs, but does for the same recipe put there by hand", async () => {
    const steak = await recipeWith(alice, "Steak", "Beef");
    await put(bob, { diet: "vegan" });
    await newRule({ ignoreDietaryNeeds: true });
    const [entry] = await fill();
    expect(entry).toMatchObject({ title: "Steak", unsuitableFor: [] });
    const byHand = await ok<MealPlanEntry>(alice, "/meal-plan/entries", "POST", { date: "2026-12-17", slotId: dinner, recipeId: steak.id });
    expect(byHand.unsuitableFor).toHaveLength(1);
  });

  it("suggests nothing that does not suit everyone", async () => {
    setSystemTime(new Date("2026-12-15T10:00:00Z"));
    const soup = await recipeWith(alice, "Leek soup", "Leek");
    await recipeWith(alice, "Leek quiche", "Leek", "Eggs");
    await recipeWith(alice, "Leek potatoes", "Leek", "Potatoes");
    await ok(alice, "/meal-plan/entries", "POST", { date: "2026-12-15", slotId: dinner, recipeId: soup.id });
    const suggested = () => ok<MealPlanSuggestions>(alice, `/meal-plan/suggestions?date=${day}`).then(({ suggestions }) => suggestions.map(({ recipe }) => recipe.title).sort());
    expect(await suggested()).toEqual(["Leek potatoes", "Leek quiche"]);
    await put(bob, { diet: "vegan" });
    expect(await suggested()).toEqual(["Leek potatoes"]);
  });
});

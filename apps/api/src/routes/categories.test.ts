import type { LiveEvent } from "@risu/shared/live";
import { instanceTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { categories } from "../db/schema";
import { updateSettings } from "../lib/instance/settings";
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
type Cat = { id: string; name: string; icon: string; tint: string | null; mealShare: number | null; recipeCount?: number };

/** The first user of a fresh instance is the admin */
async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  const bob = await createTestUser(test.ctx);
  return { admin, alice, bob };
}

const adminPath = "/api/v1/admin/categories";
const create = (user: TestUser | undefined, payload: unknown) => request(app, adminPath, { method: "POST", body: payload, cookie: user?.cookie });
const patch = (user: TestUser | undefined, id: string, payload: unknown) => request(app, `${adminPath}/${id}`, { method: "PATCH", body: payload, cookie: user?.cookie });
const remove = (user: TestUser | undefined, id: string) => request(app, `${adminPath}/${id}`, { method: "DELETE", cookie: user?.cookie });
const listPublic = (user?: TestUser) => request(app, "/api/v1/categories", { cookie: user?.cookie });

async function createRecipe(user: TestUser, categoryIds: string[] = [], overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "Soup", language: "en", categoryIds, ...overrides }, cookie: user.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string; categoryIds: string[] };
}

async function newCategory(admin: TestUser, name: string): Promise<Cat> {
  return jsonOf(await create(admin, { name }));
}

describe("admin permissions", () => {
  it("answer 401 to visitors, 403 to users and banned admins, on every admin route", async () => {
    const { admin, alice } = await setup();
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    const { id } = await newCategory(admin, "Soups");
    const calls = (user?: TestUser) => [
      request(app, adminPath, { cookie: user?.cookie }),
      create(user, { name: "X" }),
      patch(user, id, { name: "Y" }),
      remove(user, id),
    ];
    for (const response of await Promise.all(calls())) {
      expect(response.status).toBe(401);
    }
    for (const response of await Promise.all(calls(alice))) {
      expect(response.status).toBe(403);
    }
    for (const response of await Promise.all(calls(banned))) {
      expect(response.status).toBe(403);
    }
    expect(await jsonOf(await patch(admin, id, {}))).toMatchObject({ error: "validation_failed" });
    expect((await listPublic(admin)).status).toBe(200);
  });
});

describe("GET /api/v1/categories", () => {
  it("lists the categories by name for users", async () => {
    const { admin, alice } = await setup();
    await newCategory(admin, "Zucchini");
    await newCategory(admin, "Éclair");
    const names = ((await jsonOf(await listPublic(alice))) as Cat[]).map((category) => category.name);
    expect(names).toEqual(["Breakfast", "Dessert", "Dinner", "Éclair", "Lunch", "Zucchini"]);
  });

  it("is closed to visitors, and open while public content is on", async () => {
    await setup();
    expect((await listPublic()).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect((await listPublic()).status).toBe(200);
  });

  it("answers 403 to banned users", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await listPublic(banned)).status).toBe(403);
  });
});

describe("creating and editing", () => {
  it("creates a category with icon and tint, defaulting to the pot and no tint", async () => {
    const { admin } = await setup();
    const response = await create(admin, { name: " Soups ", icon: "soup", tint: "sky" });
    expect(response.status).toBe(201);
    expect(await jsonOf(response)).toMatchObject({ name: "Soups", icon: "soup", tint: "sky", recipeCount: 0 });
    expect(await newCategory(admin, "Plain")).toMatchObject({ icon: "pot", tint: null });
  });

  it("has no meal slot any more: one sent by an old client is ignored", async () => {
    const { admin } = await setup();
    const created = await jsonOf(await create(admin, { name: "Brunch", meal: "breakfast" }));
    expect(created).not.toHaveProperty("meal");
    expect((await patch(admin, created.id, { meal: "dinner" })).status).toBe(400);
    expect(((await jsonOf(await listPublic(admin))) as object[]).every((category) => !("meal" in category))).toBe(true);
  });

  it("validates the input", async () => {
    const { admin } = await setup();
    for (const payload of [{}, { name: " " }, { name: "a".repeat(41) }, { name: "A", icon: "rocket" }, { name: "A", tint: "neon" }, { name: "A", icon: "sparkles" }]) {
      expect((await create(admin, payload)).status).toBe(400);
    }
    expect((await create(admin, { name: "a".repeat(40) })).status).toBe(201);
  });

  it("refuses a name that exists, ignoring case", async () => {
    const { admin } = await setup();
    const response = await create(admin, { name: "BREAKFAST" });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toMatchObject({ error: "conflict" });
    const other = await newCategory(admin, "Soups");
    expect((await patch(admin, other.id, { name: "dinner" })).status).toBe(409);
    expect((await create(admin, { name: "äpfel" })).status).toBe(201);
    expect((await create(admin, { name: "ÄPFEL" })).status).toBe(409);
  });

  it("updates only the fields sent and lets a category keep its own name", async () => {
    const { admin } = await setup();
    const { id } = await newCategory(admin, "Soups");
    expect(await jsonOf(await patch(admin, id, { icon: "soup", tint: "teal" }))).toMatchObject({ name: "Soups", icon: "soup", tint: "teal" });
    expect(await jsonOf(await patch(admin, id, { name: "SOUPS", tint: null }))).toMatchObject({ name: "SOUPS", icon: "soup", tint: null });
    expect((await patch(admin, id, { icon: "rocket" })).status).toBe(400);
  });

  it("stores a share of the day of 1 to 100 whole percent, or none", async () => {
    const { admin } = await setup();
    expect(await newCategory(admin, "Plain")).toMatchObject({ mealShare: null });
    const created = await jsonOf(await create(admin, { name: "Morgens", mealShare: 25 }));
    expect(created).toMatchObject({ name: "Morgens", mealShare: 25, recipeCount: 0 });
    expect(await jsonOf(await patch(admin, created.id, { name: "Am Morgen" }))).toMatchObject({ name: "Am Morgen", mealShare: 25 });
    expect(await jsonOf(await patch(admin, created.id, { mealShare: 100 }))).toMatchObject({ mealShare: 100 });
    expect(await jsonOf(await patch(admin, created.id, { mealShare: 1 }))).toMatchObject({ mealShare: 1 });
    expect(await jsonOf(await patch(admin, created.id, { mealShare: null }))).toMatchObject({ mealShare: null });
    for (const mealShare of [0, 101, 12.5, -5, "25"]) {
      expect((await patch(admin, created.id, { mealShare })).status).toBe(400);
      expect((await create(admin, { name: `Share ${mealShare}`, mealShare })).status).toBe(400);
    }
    const listed = ((await jsonOf(await listPublic(admin))) as Cat[]).map((category) => [category.name, category.mealShare]);
    expect(listed).toEqual([["Am Morgen", null], ["Breakfast", 25], ["Dessert", 10], ["Dinner", 35], ["Lunch", 35], ["Plain", null]]);
  });

  it("lets only admins set the share", async () => {
    const { admin, alice } = await setup();
    const { id } = await newCategory(admin, "Soups");
    expect((await patch(alice, id, { mealShare: 35 })).status).toBe(403);
    expect((await patch(undefined, id, { mealShare: 35 })).status).toBe(401);
    expect((await create(alice, { name: "Brunch", mealShare: 25 })).status).toBe(403);
    expect(((await jsonOf(await listPublic(admin))) as Cat[]).find((category) => category.id === id)?.mealShare).toBeNull();
  });

  it("answers 404 for an unknown category", async () => {
    const { admin } = await setup();
    expect((await patch(admin, "nope", { name: "X" })).status).toBe(404);
    expect((await remove(admin, "nope")).status).toBe(404);
  });
});

describe("recipes and categories", () => {
  it("stores the categories the owner sets, on create and on update", async () => {
    const { admin, alice } = await setup();
    const soups = await newCategory(admin, "Soups");
    const salads = await newCategory(admin, "Salads");
    const recipe = await createRecipe(alice, [soups.id, soups.id]);
    expect(recipe.categoryIds).toEqual([soups.id]);
    const updated = await jsonOf(await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: { title: "Soup", language: "en", categoryIds: [salads.id] }, cookie: alice.cookie }));
    expect(updated.categoryIds).toEqual([salads.id]);
    const cleared = await jsonOf(await request(app, `/api/v1/recipes/${recipe.id}`, { method: "PUT", body: { title: "Soup", language: "en" }, cookie: alice.cookie }));
    expect(cleared.categoryIds).toEqual([]);
  });

  it("rejects unknown category ids and stores nothing", async () => {
    const { alice } = await setup();
    const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "Soup", language: "en", categoryIds: ["nope"] }, cookie: alice.cookie });
    expect(response.status).toBe(400);
    expect(await jsonOf(response)).toMatchObject({ error: "validation_failed", issues: [{ path: ["categoryIds", 0] }] });
    const { id } = await createRecipe(alice);
    const update = await request(app, `/api/v1/recipes/${id}`, { method: "PUT", body: { title: "Soup", language: "en", categoryIds: ["nope"] }, cookie: alice.cookie });
    expect(update.status).toBe(400);
  });

  it("returns categoryIds on list items and filters by category", async () => {
    const { admin, alice } = await setup();
    const soups = await newCategory(admin, "Soups");
    const withCategory = await createRecipe(alice, [soups.id]);
    await createRecipe(alice);
    const all = await jsonOf(await request(app, "/api/v1/recipes", { cookie: alice.cookie }));
    expect(all.items).toHaveLength(2);
    const filtered = await jsonOf(await request(app, `/api/v1/recipes?category=${soups.id}`, { cookie: alice.cookie }));
    expect(filtered.items.map((item: { id: string }) => item.id)).toEqual([withCategory.id]);
    expect(filtered.items[0].categoryIds).toEqual([soups.id]);
    expect(filtered.total).toBe(1);
    expect((await jsonOf(await request(app, "/api/v1/recipes?category=nope", { cookie: alice.cookie }))).items).toEqual([]);
  });
});

describe("admin list and delete", () => {
  it("counts every recipe using a category, other people's private ones too, and nothing more", async () => {
    const { admin, alice, bob } = await setup();
    const soups = await newCategory(admin, "Soups");
    await createRecipe(alice, [soups.id]);
    await createRecipe(bob, [soups.id], { visibility: "public" });
    const list = (await jsonOf(await request(app, adminPath, { cookie: admin.cookie }))) as Cat[];
    expect(list.find((category) => category.id === soups.id)).toEqual({ ...soups, recipeCount: 2, createdAt: expect.any(String) } as Cat);
    expect(list.map((category) => category.name)).toEqual(["Breakfast", "Dessert", "Dinner", "Lunch", "Soups"]);
  });

  it("deletes the category, strips it from the recipes and says how many were affected", async () => {
    const { admin, alice, bob } = await setup();
    const soups = await newCategory(admin, "Soups");
    const salads = await newCategory(admin, "Salads");
    const mine = await createRecipe(alice, [soups.id, salads.id]);
    await createRecipe(bob, [soups.id]);
    const response = await remove(admin, soups.id);
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toEqual({ affectedRecipes: 2 });
    const recipe = await jsonOf(await request(app, `/api/v1/recipes/${mine.id}`, { cookie: alice.cookie }));
    expect(recipe.categoryIds).toEqual([salads.id]);
    expect(((await jsonOf(await listPublic(alice))) as Cat[]).map((category) => category.id)).not.toContain(soups.id);
  });

  it("reports zero for a category nothing uses", async () => {
    const { admin } = await setup();
    const { id } = await newCategory(admin, "Unused");
    expect(await jsonOf(await remove(admin, id))).toEqual({ affectedRecipes: 0 });
  });

  it("removes a deleted recipe from the counts", async () => {
    const { admin, alice } = await setup();
    const soups = await newCategory(admin, "Soups");
    const { id } = await createRecipe(alice, [soups.id]);
    await request(app, `/api/v1/recipes/${id}`, { method: "DELETE", cookie: alice.cookie });
    const list = (await jsonOf(await request(app, adminPath, { cookie: admin.cookie }))) as Cat[];
    expect(list.find((category) => category.id === soups.id)?.recipeCount).toBe(0);
  });
});

describe("live updates", () => {
  it("tell every open app about category changes, and about nothing that failed", async () => {
    const { admin, alice } = await setup();
    const events: LiveEvent[] = [];
    test.ctx.live.hub.subscribe([instanceTopic], { onEvent: (event) => events.push(event), onClose: () => {} });
    const { id } = await newCategory(admin, "Soups");
    await patch(admin, id, { name: "Broths" });
    await remove(admin, id);
    expect(events.map((event) => [event.type, event.payload])).toEqual(Array.from({ length: 3 }, () => ["changed", { resource: "categories" }]));
    await create(alice, { name: "Nope" });
    await create(admin, { name: "dinner" });
    expect(events).toHaveLength(3);
  });
});

describe("database", () => {
  it("keeps names unique ignoring ASCII case even without the check in code", () => {
    expect(() => test.ctx.db.insert(categories).values([{ name: "Soups", icon: "pot", tint: null }, { name: "soups", icon: "pot", tint: null }]).run()).toThrow();
  });
});

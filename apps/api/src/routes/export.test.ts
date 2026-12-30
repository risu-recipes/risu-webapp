import type { UserExport } from "@risu/shared/export";
import type { AuthUser } from "../lib/auth/types";
import type { TestUser } from "../test/authHelpers";
import { exportFormatVersion, exportJsonName } from "@risu/shared/export";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../app";
import { cookedEvents } from "../db/schema";
import { rateLimits } from "../lib/http/rateLimits";
import { buildUserExport } from "../lib/me/userExport";
import { notify } from "../lib/notifications/notify";
import { createWebhook } from "../lib/webhooks/webhooks";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
import { photoWithGps, uploadPicture } from "../test/images";
import { unzip } from "../test/zips";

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
  await createTestUser(test.ctx, { role: "admin" });
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

const createRecipeWithStep = (user: TestUser, overrides: Record<string, unknown> = {}) =>
  createRecipe(app, user, { stepCategories: [{ steps: [{ id: "s1", text: "Boil" }] }], ...overrides });
const zipOf = async (user: TestUser) => {
  const response = await call(app, user, "/me/export");
  expect(response.status).toBe(200);
  return unzip(new Uint8Array(await response.arrayBuffer()));
};
const exportOf = async (user: TestUser) => JSON.parse(new TextDecoder().decode((await zipOf(user)).get(exportJsonName))) as UserExport;

describe("GET /me/export access", () => {
  it("answers 401 to visitors and 403 to banned users", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, undefined, "/me/export")).status).toBe(401);
    expect((await call(app, banned, "/me/export")).status).toBe(403);
  });

  it("is a zip download named after the user and the day", async () => {
    const { alice } = await setup();
    const response = await call(app, alice, "/me/export");
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="risu-export-${alice.username}-${new Date().toISOString().slice(0, 10)}.zip"`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect([...(await unzip(new Uint8Array(await response.arrayBuffer()))).keys()]).toEqual([exportJsonName]);
  });

  it("is rate limited", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { alice } = await setup();
    const statuses: number[] = [];
    for (let index = 0; index <= rateLimits.dataExport.max; index++) {
      statuses.push((await request(app, "/api/v1/me/export", { cookie: alice.cookie, peerIp: "203.0.113.9" })).status);
    }
    expect(statuses).toEqual([...(Array.from({ length: rateLimits.dataExport.max }).fill(200) as number[]), 429]);
  });
});

describe("GET /me/export/check", () => {
  const check = (cookie?: string) => request(app, "/api/v1/me/export/check", { cookie, peerIp: "203.0.113.9" });

  it("answers 401 to visitors and 403 to banned users, as the export does", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, undefined, "/me/export/check")).status).toBe(401);
    expect((await call(app, banned, "/me/export/check")).status).toBe(403);
  });

  it("answers 204 as often as it is asked, and takes nothing from the exports", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { alice } = await setup();
    for (let index = 0; index <= rateLimits.dataExport.max; index++) {
      expect((await check(alice.cookie)).status).toBe(204);
    }
    for (let index = 0; index < rateLimits.dataExport.max; index++) {
      expect((await request(app, "/api/v1/me/export", { cookie: alice.cookie, peerIp: "203.0.113.9" })).status).toBe(200);
    }
  });

  it("answers the export's 429 once the exports of the address are used up", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { alice, bob } = await setup();
    for (let index = 0; index < rateLimits.dataExport.max; index++) {
      await request(app, "/api/v1/me/export", { cookie: alice.cookie, peerIp: "203.0.113.9" });
    }
    const refused = await check(bob.cookie);
    expect(refused.status).toBe(429);
    expect(await jsonOf(refused)).toMatchObject({ error: "rate_limited" });
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await request(app, "/api/v1/me/export/check", { cookie: bob.cookie, peerIp: "203.0.113.10" })).status).toBe(204);
  });
});

describe("GET /me/export content", () => {
  it("is empty but complete for a new user", async () => {
    const { alice } = await setup();
    const data = await exportOf(alice);
    expect(data).toMatchObject({ formatVersion: exportFormatVersion, recipes: [], categories: [], labels: [], labelAssignments: [], cooked: [], saved: [], shoppingList: null, household: null, collections: [], savedCollections: [], ratings: [], mealPlan: null, avatarFile: null, notifications: [], reports: [], webhooks: [], shareLinks: [], nutritionProfile: null });
    expect(data.notificationPreferences).toMatchObject({ household_invite: { inApp: true, email: false } });
    expect(data.notificationPreferences).not.toHaveProperty("report_new");
    // The export keeps the choice the settings screen hides
    expect(data.notificationPreferences).toMatchObject({ webhook_paused: { inApp: true, email: false } });
    expect(new Date(data.exportedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(data.profile).toMatchObject({ id: alice.id, email: alice.email, units: "original", theme: "system" });
  });

  it("holds the profile and preferences", async () => {
    const { alice } = await setup();
    await call(app, alice, "/me/profile", { method: "PATCH", body: { displayName: "Alice", bio: "Cook" } });
    await call(app, alice, "/me/preferences", { method: "PATCH", body: { units: "metric", theme: "dark", locale: "de", timezone: "Europe/Berlin" } });
    expect((await exportOf(alice)).profile).toMatchObject({ displayName: "Alice", bio: "Cook", units: "metric", theme: "dark", locale: "de", timezone: "Europe/Berlin" });
  });

  it("holds the daily needs set for nutrition", async () => {
    const { alice } = await setup();
    await call(app, alice, "/me/nutrition-profile", { method: "PUT", body: { ownKcal: 2100, weightKg: 70 } });
    expect((await exportOf(alice)).nutritionProfile).toMatchObject({ ownKcal: 2100, weightKg: 70, formula: null, goalPercent: null });
    await call(app, alice, "/me/nutrition-profile", { method: "PUT", body: { formula: "female", birthYear: 1990, heightCm: 168, weightKg: 63, activity: "active", goalPercent: -20 } });
    const profile = (await exportOf(alice)).nutritionProfile;
    expect(profile).toMatchObject({ formula: "female", goalPercent: -20, ownKcal: null });
    expect(profile).not.toHaveProperty("goal");
  });

  it("holds the diet and allergies", async () => {
    const { alice } = await setup();
    expect((await exportOf(alice)).dietaryNeeds).toEqual({ diet: null, avoids: [] });
    await call(app, alice, "/me/dietary-needs", { method: "PUT", body: { diet: "vegan", avoids: ["nuts"] } });
    expect((await exportOf(alice)).dietaryNeeds).toEqual({ diet: "vegan", avoids: ["nuts"] });
  });

  it("holds every own recipe in full, whatever its visibility, with its pictures and collection covers as files in the zip", async () => {
    const { alice } = await setup();
    const categories = (await jsonOf(await call(app, alice, "/categories"))) as { id: string }[];
    const priv = await createRecipeWithStep(alice, { title: "Private", note: "Secret sauce", categoryIds: [categories[0].id] });
    const pub = await createRecipeWithStep(alice, { title: "Public", visibility: "public" });
    const hh = await createRecipeWithStep(alice, { title: "Household", visibility: "household" });
    const bytes = await photoWithGps();
    expect((await uploadPicture(app, alice, `/recipes/${priv.id}/cover`, bytes)).status).toBe(200);
    expect((await uploadPicture(app, alice, `/recipes/${priv.id}/steps/s1/picture`, bytes)).status).toBe(200);
    const collection = (await jsonOf(await call(app, alice, "/collections", { body: { name: "Covered" } }))) as { id: string };
    expect((await uploadPicture(app, alice, `/collections/${collection.id}/cover`, bytes)).status).toBe(200);

    expect((await uploadPicture(app, alice, "/me/avatar", bytes)).status).toBe(200);

    const files = await zipOf(alice);
    const data = JSON.parse(new TextDecoder().decode(files.get(exportJsonName))) as UserExport;
    expect(data.recipes.map((recipe) => recipe.title).sort()).toEqual(["Household", "Private", "Public"]);
    expect(data.recipes.map((recipe) => recipe.id).sort()).toEqual([priv.id, pub.id, hh.id].sort());
    const exported = data.recipes.find((recipe) => recipe.id === priv.id)!;
    expect(exported.note).toBe("Secret sauce");
    expect(exported.stepCategories[0].steps[0]).toMatchObject({ id: "s1", text: "Boil" });
    expect(exported.categoryIds).toEqual([categories[0].id]);
    expect(exported.coverFile).toBe(`pictures/recipes/${priv.id}/cover.webp`);
    expect(exported.stepPictureFiles).toEqual({ s1: `pictures/recipes/${priv.id}/steps/s1.webp` });
    expect(data.avatarFile).toBe(`pictures/avatars/${alice.id}.webp`);
    const collectionCover = `pictures/collections/${collection.id}/cover.webp`;
    expect(data.collections[0]!.coverFile).toBe(collectionCover);
    expect([...files.keys()].sort()).toEqual([exportJsonName, data.avatarFile!, exported.coverFile!, exported.stepPictureFiles.s1, collectionCover].sort());
    expect(new TextDecoder().decode(files.get(collectionCover)!.slice(8, 12))).toBe("WEBP");
    const cover = files.get(exported.coverFile!)!;
    expect(new TextDecoder().decode(cover.slice(8, 12))).toBe("WEBP");
    expect(data.categories.map((category) => category.id)).toEqual([categories[0].id]);
    expect(data.categories[0]).toMatchObject({ name: "Breakfast", mealShare: 25 });
    expect(data.recipes.find((recipe) => recipe.id === pub.id)!).toMatchObject({ coverFile: null, stepPictureFiles: {} });
  });

  it("reads the recipes in batches, so a large library does not take one query set per recipe", async () => {
    const { alice } = await setup();
    const user = (await test.ctx.auth.api.getSession({ headers: new Headers({ cookie: alice.cookie }) }))!.user as AuthUser;
    const statements = () => {
      const prepare = spyOn(test.ctx.db.$client, "prepare");
      const query = spyOn(test.ctx.db.$client, "query");
      const { data } = buildUserExport(test.ctx, user);
      const used = prepare.mock.calls.length + query.mock.calls.length;
      prepare.mockRestore();
      query.mockRestore();
      return { used, data };
    };
    await createRecipeWithStep(alice, { title: "One" });
    const few = statements();
    for (let index = 0; index < 10; index++) {
      await createRecipeWithStep(alice, { title: `More ${index}` });
    }
    const many = statements();
    expect(many.data.recipes).toHaveLength(11);
    expect(many.used).toBe(few.used);
    const { lastCookedAt: _cooked, saved: _saved, nutrition: _nutrition, ingredientFoods: _foods, unsuitable: _unsuitable, myCopyId: _copy, ...one } = (await jsonOf(await call(app, alice, `/recipes/${many.data.recipes[0].id}`))) as Record<string, unknown>;
    expect(many.data.recipes[0]).toMatchObject(one);
    // Derived from the server's food list, not user data
    expect(many.data.recipes[0]).not.toHaveProperty("nutrition");
    expect(many.data.recipes[0]).not.toHaveProperty("ingredientFoods");
    expect(many.data.recipes[0]).not.toHaveProperty("unsuitable");
  });

  it("holds the labels used, own cooked history, saved references and the personal shopping list", async () => {
    const { alice, bob } = await setup();
    const mine = await createRecipeWithStep(alice);
    const bobs = await createRecipeWithStep(bob, { title: "Bob's", visibility: "public" });
    const labels = (await jsonOf(await call(app, alice, "/labels"))) as { id: string; text: string }[];
    await call(app, alice, `/recipes/${mine.id}/labels`, { method: "PUT", body: { labelIds: [labels[0].id] } });
    await call(app, alice, `/recipes/${bobs.id}/save`, { method: "PUT" });
    await call(app, alice, `/recipes/${bobs.id}/labels`, { method: "PUT", body: { labelIds: [labels[1].id] } });
    await call(app, alice, `/recipes/${mine.id}/cooked`, { body: {} });
    await call(app, alice, "/shopping-list/items", { body: { name: "Milk", amount: 2, unit: "l" } });
    await call(app, alice, "/shopping-list/recipes", { body: { recipeId: mine.id } });

    const data = await exportOf(alice);
    expect(data.recipes.find((recipe) => recipe.id === mine.id)!.labelIds).toEqual([labels[0].id]);
    expect(data.labels.map((label) => label.id).sort()).toEqual([labels[0].id, labels[1].id].sort());
    expect(data.labelAssignments).toHaveLength(2);
    expect(data.cooked).toMatchObject([{ recipeId: mine.id }]);
    expect(data.saved.map((saved) => [saved.recipeId, saved.title])).toEqual([[bobs.id, "Bob's"]]);
    expect(data.recipes.map((recipe) => recipe.id)).toEqual([mine.id]);
    expect(data.shoppingList!.manual).toMatchObject([{ name: "Milk", amount: 2, unit: "l" }]);
    expect(data.shoppingList!.recipes).toMatchObject([{ recipeId: mine.id, recipeTitle: "Soup" }]);
  });
});

describe("GET /me/export account data", () => {
  it("holds the notifications, the reports sent, the webhooks without secrets and the share links", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipeWithStep(alice, { title: "Shared" });
    const bobs = await createRecipeWithStep(bob, { title: "Spam", visibility: "public" });
    const link = await call(app, alice, `/recipes/${recipe.id}/share-links`, { body: {} });
    expect(link.status).toBe(201);
    const { token } = (await link.json()) as { token: string };
    expect((await call(app, alice, "/reports", { body: { targetType: "recipe", targetId: bobs.id, reason: "spam", note: "Ads" } })).status).toBe(201);
    notify(test.ctx, [alice.id], "invite_accepted", { via: "instance", userName: "Carla" });
    const webhook = createWebhook(test.ctx, alice.id, { url: "https://hooks.example.com/in", events: ["recipe.created"] });

    const data = await exportOf(alice);
    expect(data.notifications).toMatchObject([{ kind: "invite_accepted" }]);
    expect(data.reports).toMatchObject([{ targetType: "recipe", targetId: bobs.id, targetTitle: "Spam", reason: "spam", note: "Ads", status: "open" }]);
    expect(data.reports[0]).not.toHaveProperty("resolutionNote");
    expect(data.webhooks).toEqual([{ id: webhook.webhook.id, url: "https://hooks.example.com/in", events: ["recipe.created"], active: true, disabledReason: null, createdAt: expect.any(String) }]);
    expect(JSON.stringify(data)).not.toContain(webhook.secret);
    expect(data.shareLinks).toMatchObject([{ recipeId: recipe.id }]);
    // The file must not open the recipe
    expect(data.shareLinks[0]).not.toHaveProperty("url");
    expect(JSON.stringify(data)).not.toContain(token);
    expect((await exportOf(bob)).reports).toEqual([]);
  });
});

describe("GET /me/export privacy", () => {
  it("contains nothing of other users, not even their recipes' contents", async () => {
    const { alice, bob } = await setup();
    await createRecipeWithStep(alice, { title: "Alice's" });
    const bobPrivate = await createRecipeWithStep(bob, { title: "Bob private", note: "bobs-secret-note" });
    const bobPublic = await createRecipeWithStep(bob, { title: "Bob public", visibility: "public", note: "bobs-public-note" });
    const labels = (await jsonOf(await call(app, alice, "/labels"))) as { id: string }[];
    await call(app, bob, `/recipes/${bobPrivate.id}/labels`, { method: "PUT", body: { labelIds: [labels[0].id] } });
    await call(app, bob, `/recipes/${bobPublic.id}/cooked`, { body: {} });
    await call(app, bob, "/shopping-list/items", { body: { name: "Bobs item" } });
    await call(app, alice, `/recipes/${bobPublic.id}/save`, { method: "PUT" });

    const text = JSON.stringify(await exportOf(alice));
    for (const secret of [bob.email, "Bob private", "bobs-secret-note", "bobs-public-note", "Bobs item", bobPrivate.id]) {
      expect(text).not.toContain(secret);
    }
    const data = JSON.parse(text) as UserExport;
    expect(data.labelAssignments).toEqual([]);
    expect(data.cooked).toEqual([]);
    expect(data.saved.map((saved) => saved.recipeId)).toEqual([bobPublic.id]);
  });

  it("includes only the user's own household data, never members' recipes, history or the shared list", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [bob, alice]);
    const mine = await createRecipeWithStep(alice);
    const shared = await createRecipeWithStep(bob, { title: "Bob household", visibility: "household" });
    test.ctx.db.insert(cookedEvents).values({ userId: bob.id, recipeId: mine.id, cookedAt: new Date(Date.now() - 3_600_000) }).run();
    await call(app, alice, `/recipes/${mine.id}/cooked`, { body: {} });
    await call(app, bob, "/shopping-list/items", { body: { name: "Household milk" } });

    const data = await exportOf(alice);
    expect(data.household).toEqual({ name: "Home", role: "member" });
    expect(data.recipes.map((recipe) => recipe.id)).toEqual([mine.id]);
    expect(data.recipes[0]).not.toHaveProperty("lastCookedAt");
    expect(data.cooked).toHaveLength(1);
    expect(test.ctx.db.select().from(cookedEvents).all()).toHaveLength(2);
    expect(data.shoppingList).toBeNull();
    const text = JSON.stringify(data);
    for (const secret of [bob.id, bob.email, shared.id, "Household milk"]) {
      expect(text).not.toContain(secret);
    }
    expect((await exportOf(bob)).household).toEqual({ name: "Home", role: "manager" });
  });

  it("exports the personal list of a user who is in a household now, without the household's", async () => {
    const { alice, bob } = await setup();
    await call(app, alice, "/shopping-list/items", { body: { name: "Mine" } });
    createHousehold(test.ctx, [bob, alice]);
    await call(app, bob, "/shopping-list/items", { body: { name: "Shared" } });
    const data = await exportOf(alice);
    expect(data.shoppingList!.manual.map((item) => item.name)).toEqual(["Mine"]);
  });
});

describe("GET /me/export planning and community data", () => {
  const range = "?from=2026-12-14&to=2026-12-20";

  it("holds the user's own collections in order, the ratings they gave and their notification preferences", async () => {
    const { alice, bob } = await setup();
    const mine = await createRecipeWithStep(alice, { title: "Mine" });
    const theirs = await createRecipeWithStep(bob, { title: "Theirs", visibility: "public" });
    const first = (await jsonOf(await call(app, alice, "/collections", { body: { name: "Dinners", description: "Fast", visibility: "public" } }))) as { id: string };
    await call(app, alice, `/collections/${first.id}/recipes/${theirs.id}`, { method: "PUT" });
    await call(app, alice, `/collections/${first.id}/recipes/${mine.id}`, { method: "PUT" });
    await call(app, bob, "/collections", { body: { name: "Bob's secret" } });
    expect((await call(app, alice, `/recipes/${theirs.id}/rating`, { method: "PUT", body: { stars: 4 } })).status).toBe(200);
    expect((await call(app, alice, "/notifications/preferences", { method: "PATCH", body: { kinds: { household_invite: { email: true } } } })).status).toBe(200);

    const data = await exportOf(alice);
    expect(data.collections).toHaveLength(1);
    expect(data.collections[0]).toMatchObject({ id: first.id, name: "Dinners", description: "Fast", visibility: "public", recipeIds: [theirs.id, mine.id], coverFile: null });
    expect(data.ratings).toMatchObject([{ recipeId: theirs.id, stars: 4 }]);
    expect(data.notificationPreferences.household_invite).toEqual({ inApp: true, email: true });
    const text = JSON.stringify(data);
    expect(text).not.toContain("Bob's secret");
    expect((await exportOf(bob)).ratings).toEqual([]);
  });

  it("holds references to the collections the user saved, also after they went private", async () => {
    const { alice, bob } = await setup();
    const shown = (await jsonOf(await call(app, bob, "/collections", { body: { name: "Bob's soups", visibility: "public" } }))) as { id: string };
    const hidden = (await jsonOf(await call(app, bob, "/collections", { body: { name: "Bob's cakes", visibility: "public" } }))) as { id: string };
    const theirs = await createRecipeWithStep(bob, { title: "Bob's recipe", visibility: "public" });
    await call(app, bob, `/collections/${shown.id}/recipes/${theirs.id}`, { method: "PUT" });
    expect((await call(app, alice, `/collections/${shown.id}/save`, { method: "PUT" })).status).toBeLessThan(300);
    expect((await call(app, alice, `/collections/${hidden.id}/save`, { method: "PUT" })).status).toBeLessThan(300);
    expect((await call(app, bob, `/collections/${hidden.id}`, { method: "PATCH", body: { visibility: "private" } })).status).toBe(200);

    const data = await exportOf(alice);
    const byId = Object.fromEntries(data.savedCollections.map((entry) => [entry.collectionId, entry]));
    expect(data.savedCollections).toHaveLength(2);
    expect(byId[shown.id]).toMatchObject({ name: "Bob's soups", owner: { id: bob.id }, available: true });
    expect(byId[hidden.id]).toMatchObject({ name: "Bob's cakes", available: false });
    expect(JSON.stringify(data.savedCollections)).not.toContain(theirs.id);
    expect((await exportOf(bob)).savedCollections).toEqual([]);
  });

  it("holds the personal meal plan: slots, rules and entries, without emptied slots", async () => {
    const { alice } = await setup();
    const recipe = await createRecipeWithStep(alice, { title: "Pasta" });
    const view = (await jsonOf(await call(app, alice, `/meal-plan${range}`))) as { plan: { slots: { id: string; name: string }[] } };
    const [breakfast, , dinner] = view.plan.slots;
    await call(app, alice, "/meal-plan/entries", { body: { date: "2026-12-15", slotId: dinner!.id, recipeId: recipe.id, servings: 3, note: "Extra cheese" } });
    const removed = (await jsonOf(await call(app, alice, "/meal-plan/entries", { body: { date: "2026-12-16", slotId: dinner!.id, title: "Gone" } }))) as { id: string };
    await call(app, alice, `/meal-plan/entries/${removed.id}`, { method: "DELETE" });
    expect((await call(app, alice, "/meal-plan/rules", { body: { name: "Quick", slotIds: [breakfast!.id], weekdays: [1, 2], maxTotalMinutes: 20, diet: "vegan", avoids: ["nuts"], ignoreDietaryNeeds: true } })).status).toBe(201);

    const { mealPlan } = await exportOf(alice);
    expect(mealPlan!.slots.map((slot) => slot.name)).toEqual(view.plan.slots.map((slot) => slot.name));
    expect(mealPlan!.rules.at(-1)).toMatchObject({ name: "Quick", slotIds: [breakfast!.id], weekdays: [1, 2], maxTotalMinutes: 20, diet: "vegan", avoids: ["nuts"], ignoreDietaryNeeds: true });
    expect(mealPlan!.entries).toEqual([{ date: "2026-12-15", slotId: dinner!.id, title: "Pasta", recipeId: recipe.id, servings: 3, note: "Extra cheese", copy: null, source: { type: "manual", ruleName: null } }]);
  });

  it("leaves out the household's plan, but still exports the personal one of a member", async () => {
    const { alice, bob } = await setup();
    const own = (await jsonOf(await call(app, alice, `/meal-plan${range}`))) as { plan: { slots: { id: string }[] } };
    await call(app, alice, "/meal-plan/entries", { body: { date: "2026-12-15", slotId: own.plan.slots[0]!.id, title: "Alone" } });
    createHousehold(test.ctx, [bob, alice]);
    const shared = (await jsonOf(await call(app, bob, `/meal-plan${range}`))) as { plan: { slots: { id: string }[] } };
    await call(app, bob, "/meal-plan/entries", { body: { date: "2026-12-15", slotId: shared.plan.slots[0]!.id, title: "Together" } });

    const data = await exportOf(alice);
    expect(data.mealPlan!.entries.map((entry) => entry.title)).toEqual(["Alone"]);
    expect(JSON.stringify(data)).not.toContain("Together");
    expect((await exportOf(bob)).mealPlan).toBeNull();
  });
});

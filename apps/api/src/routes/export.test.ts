import type { UserExport } from "@risu/shared/export";
import type { AuthUser } from "../lib/auth/types";
import { exportFormatVersion, exportJsonName } from "@risu/shared/export";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../app";
import { cookedEvents, householdMembers, households } from "../db/schema";
import { rateLimits } from "../lib/auth/rateLimits";
import { buildUserExport } from "../lib/me/userExport";
import { notify } from "../lib/notifications/notify";
import { createWebhook } from "../lib/webhooks/webhooks";
import { createTestUser, jsonOf, request, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { photoWithGps } from "../test/images";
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

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

async function setup() {
  await createTestUser(test.ctx, { role: "admin" });
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

async function createRecipe(user: TestUser, overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", {
    method: "POST",
    cookie: user.cookie,
    body: { title: "Soup", language: "en", stepCategories: [{ steps: [{ id: "s1", text: "Boil" }] }], ...overrides },
  });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const call = (user: TestUser | undefined, path: string, method = "GET", body?: unknown) => request(app, `/api/v1${path}`, { method, body, cookie: user?.cookie });
const zipOf = async (user: TestUser) => {
  const response = await call(user, "/me/export");
  expect(response.status).toBe(200);
  return unzip(new Uint8Array(await response.arrayBuffer()));
};
const exportOf = async (user: TestUser) => JSON.parse(new TextDecoder().decode((await zipOf(user)).get(exportJsonName))) as UserExport;

describe("GET /me/export access", () => {
  it("answers 401 to visitors and 403 to banned users", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(undefined, "/me/export")).status).toBe(401);
    expect((await call(banned, "/me/export")).status).toBe(403);
  });

  it("is a zip download named after the user and the day", async () => {
    const { alice } = await setup();
    const response = await call(alice, "/me/export");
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

describe("GET /me/export content", () => {
  it("is empty but complete for a new user", async () => {
    const { alice } = await setup();
    const data = await exportOf(alice);
    expect(data).toMatchObject({ formatVersion: exportFormatVersion, recipes: [], categories: [], labels: [], labelAssignments: [], cooked: [], saved: [], shoppingList: null, household: null, collections: [], savedCollections: [], ratings: [], mealPlan: null, avatarFile: null, notifications: [], reports: [], webhooks: [], shareLinks: [], nutritionProfile: null });
    expect(data.notificationPreferences).toMatchObject({ household_invite: { inApp: true, email: false } });
    expect(data.notificationPreferences).not.toHaveProperty("report_new");
    // The settings screen hides paused webhooks without a webhook, the export still carries the choice
    expect(data.notificationPreferences).toMatchObject({ webhook_paused: { inApp: true, email: false } });
    expect(new Date(data.exportedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(data.profile).toMatchObject({ id: alice.id, email: alice.email, units: "original", theme: "system" });
  });

  it("holds the profile and preferences", async () => {
    const { alice } = await setup();
    await call(alice, "/me/profile", "PATCH", { displayName: "Alice", bio: "Cook" });
    await call(alice, "/me/preferences", "PATCH", { units: "metric", theme: "dark", locale: "de", timezone: "Europe/Berlin" });
    expect((await exportOf(alice)).profile).toMatchObject({ displayName: "Alice", bio: "Cook", units: "metric", theme: "dark", locale: "de", timezone: "Europe/Berlin" });
  });

  it("holds the daily needs set for nutrition", async () => {
    const { alice } = await setup();
    await call(alice, "/me/nutrition-profile", "PUT", { ownKcal: 2100, weightKg: 70 });
    expect((await exportOf(alice)).nutritionProfile).toMatchObject({ ownKcal: 2100, weightKg: 70, formula: null, goalPercent: null });
    await call(alice, "/me/nutrition-profile", "PUT", { formula: "female", birthYear: 1990, heightCm: 168, weightKg: 63, activity: "active", goalPercent: -20 });
    const profile = (await exportOf(alice)).nutritionProfile;
    expect(profile).toMatchObject({ formula: "female", goalPercent: -20, ownKcal: null });
    expect(profile).not.toHaveProperty("goal");
  });

  it("holds every own recipe in full, whatever its visibility, with its pictures and collection covers as files in the zip", async () => {
    const { alice } = await setup();
    const categories = (await jsonOf(await call(alice, "/categories"))) as { id: string }[];
    const priv = await createRecipe(alice, { title: "Private", note: "Secret sauce", categoryIds: [categories[0].id] });
    const pub = await createRecipe(alice, { title: "Public", visibility: "public" });
    const hh = await createRecipe(alice, { title: "Household", visibility: "household" });
    const bytes = await photoWithGps();
    const put = (path: string) => app.request(path, { method: "PUT", headers: { "origin": testOrigin, "content-type": "image/jpeg", "cookie": alice.cookie }, body: bytes });
    expect((await put(`/api/v1/recipes/${priv.id}/cover`)).status).toBe(200);
    expect((await put(`/api/v1/recipes/${priv.id}/steps/s1/picture`)).status).toBe(200);
    const collection = (await jsonOf(await call(alice, "/collections", "POST", { name: "Covered" }))) as { id: string };
    expect((await put(`/api/v1/collections/${collection.id}/cover`)).status).toBe(200);

    expect((await app.request("/api/v1/me/avatar", { method: "PUT", headers: { "origin": testOrigin, "content-type": "image/jpeg", "cookie": alice.cookie }, body: bytes })).status).toBe(200);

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
    await createRecipe(alice, { title: "One" });
    const few = statements();
    for (let index = 0; index < 10; index++) {
      await createRecipe(alice, { title: `More ${index}` });
    }
    const many = statements();
    expect(many.data.recipes).toHaveLength(11);
    expect(many.used).toBe(few.used);
    const { lastCookedAt: _cooked, saved: _saved, nutrition: _nutrition, ingredientFoods: _foods, ...one } = (await jsonOf(await call(alice, `/recipes/${many.data.recipes[0].id}`))) as Record<string, unknown>;
    expect(many.data.recipes[0]).toMatchObject(one);
    // The linked foods and the estimate are worked out from the server's food list, not data of the user's
    expect(many.data.recipes[0]).not.toHaveProperty("nutrition");
    expect(many.data.recipes[0]).not.toHaveProperty("ingredientFoods");
  });

  it("holds the labels used, own cooked history, saved references and the personal shopping list", async () => {
    const { alice, bob } = await setup();
    const mine = await createRecipe(alice);
    const bobs = await createRecipe(bob, { title: "Bob's", visibility: "public" });
    const labels = (await jsonOf(await call(alice, "/labels"))) as { id: string; text: string }[];
    await call(alice, `/recipes/${mine.id}/labels`, "PUT", { labelIds: [labels[0].id] });
    await call(alice, `/recipes/${bobs.id}/save`, "PUT");
    await call(alice, `/recipes/${bobs.id}/labels`, "PUT", { labelIds: [labels[1].id] });
    await call(alice, `/recipes/${mine.id}/cooked`, "POST", {});
    await call(alice, "/shopping-list/items", "POST", { name: "Milk", amount: 2, unit: "l" });
    await call(alice, "/shopping-list/recipes", "POST", { recipeId: mine.id });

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
    const recipe = await createRecipe(alice, { title: "Shared" });
    const bobs = await createRecipe(bob, { title: "Spam", visibility: "public" });
    const link = await call(alice, `/recipes/${recipe.id}/share-links`, "POST", {});
    expect(link.status).toBe(201);
    const { token } = (await link.json()) as { token: string };
    expect((await call(alice, "/reports", "POST", { targetType: "recipe", targetId: bobs.id, reason: "spam", note: "Ads" })).status).toBe(201);
    notify(test.ctx, [alice.id], "invite_accepted", { via: "instance", userName: "Carla" });
    const webhook = createWebhook(test.ctx, alice.id, { url: "https://hooks.example.com/in", events: ["recipe.created"] });

    const data = await exportOf(alice);
    expect(data.notifications).toMatchObject([{ kind: "invite_accepted" }]);
    expect(data.reports).toMatchObject([{ targetType: "recipe", targetId: bobs.id, targetTitle: "Spam", reason: "spam", note: "Ads", status: "open" }]);
    expect(data.reports[0]).not.toHaveProperty("resolutionNote");
    expect(data.webhooks).toEqual([{ id: webhook.webhook.id, url: "https://hooks.example.com/in", events: ["recipe.created"], active: true, disabledReason: null, createdAt: expect.any(String) }]);
    expect(JSON.stringify(data)).not.toContain(webhook.secret);
    expect(data.shareLinks).toMatchObject([{ recipeId: recipe.id }]);
    // Whoever holds the file must not be able to open the recipe with it
    expect(data.shareLinks[0]).not.toHaveProperty("url");
    expect(JSON.stringify(data)).not.toContain(token);
    expect((await exportOf(bob)).reports).toEqual([]);
  });
});

describe("GET /me/export privacy", () => {
  it("contains nothing of other users, not even their recipes' contents", async () => {
    const { alice, bob } = await setup();
    await createRecipe(alice, { title: "Alice's" });
    const bobPrivate = await createRecipe(bob, { title: "Bob private", note: "bobs-secret-note" });
    const bobPublic = await createRecipe(bob, { title: "Bob public", visibility: "public", note: "bobs-public-note" });
    const labels = (await jsonOf(await call(alice, "/labels"))) as { id: string }[];
    await call(bob, `/recipes/${bobPrivate.id}/labels`, "PUT", { labelIds: [labels[0].id] });
    await call(bob, `/recipes/${bobPublic.id}/cooked`, "POST", {});
    await call(bob, "/shopping-list/items", "POST", { name: "Bobs item" });
    await call(alice, `/recipes/${bobPublic.id}/save`, "PUT");

    const text = JSON.stringify(await exportOf(alice));
    // The saved reference names the public recipe and its owner, as the saved list does anywhere else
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
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: bob.id, timezone: "UTC" }).run();
    test.ctx.db.insert(householdMembers).values([alice, bob].map((member) => ({ householdId: "h", userId: member.id }))).run();
    const mine = await createRecipe(alice);
    const shared = await createRecipe(bob, { title: "Bob household", visibility: "household" });
    test.ctx.db.insert(cookedEvents).values({ userId: bob.id, recipeId: mine.id, cookedAt: new Date(Date.now() - 3_600_000) }).run();
    await call(alice, `/recipes/${mine.id}/cooked`, "POST", {});
    await call(bob, "/shopping-list/items", "POST", { name: "Household milk" });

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
    await call(alice, "/shopping-list/items", "POST", { name: "Mine" });
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: bob.id, timezone: "UTC" }).run();
    test.ctx.db.insert(householdMembers).values([alice, bob].map((member) => ({ householdId: "h", userId: member.id }))).run();
    await call(bob, "/shopping-list/items", "POST", { name: "Shared" });
    const data = await exportOf(alice);
    expect(data.shoppingList!.manual.map((item) => item.name)).toEqual(["Mine"]);
  });
});

describe("GET /me/export planning and community data", () => {
  const range = "?from=2026-12-14&to=2026-12-20";

  it("holds the user's own collections in order, the ratings they gave and their notification preferences", async () => {
    const { alice, bob } = await setup();
    const mine = await createRecipe(alice, { title: "Mine" });
    const theirs = await createRecipe(bob, { title: "Theirs", visibility: "public" });
    const first = (await jsonOf(await call(alice, "/collections", "POST", { name: "Dinners", description: "Fast", visibility: "public" }))) as { id: string };
    await call(alice, `/collections/${first.id}/recipes/${theirs.id}`, "PUT");
    await call(alice, `/collections/${first.id}/recipes/${mine.id}`, "PUT");
    await call(bob, "/collections", "POST", { name: "Bob's secret" });
    expect((await call(alice, `/recipes/${theirs.id}/rating`, "PUT", { stars: 4 })).status).toBe(200);
    expect((await call(alice, "/notifications/preferences", "PATCH", { kinds: { household_invite: { email: true } } })).status).toBe(200);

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
    const shown = (await jsonOf(await call(bob, "/collections", "POST", { name: "Bob's soups", visibility: "public" }))) as { id: string };
    const hidden = (await jsonOf(await call(bob, "/collections", "POST", { name: "Bob's cakes", visibility: "public" }))) as { id: string };
    const theirs = await createRecipe(bob, { title: "Bob's recipe", visibility: "public" });
    await call(bob, `/collections/${shown.id}/recipes/${theirs.id}`, "PUT");
    expect((await call(alice, `/collections/${shown.id}/save`, "PUT")).status).toBeLessThan(300);
    expect((await call(alice, `/collections/${hidden.id}/save`, "PUT")).status).toBeLessThan(300);
    expect((await call(bob, `/collections/${hidden.id}`, "PATCH", { visibility: "private" })).status).toBe(200);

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
    const recipe = await createRecipe(alice, { title: "Pasta" });
    const view = (await jsonOf(await call(alice, `/meal-plan${range}`))) as { plan: { slots: { id: string; name: string }[] } };
    const [breakfast, , dinner] = view.plan.slots;
    await call(alice, "/meal-plan/entries", "POST", { date: "2026-12-15", slotId: dinner!.id, recipeId: recipe.id, servings: 3, note: "Extra cheese" });
    const removed = (await jsonOf(await call(alice, "/meal-plan/entries", "POST", { date: "2026-12-16", slotId: dinner!.id, title: "Gone" }))) as { id: string };
    await call(alice, `/meal-plan/entries/${removed.id}`, "DELETE");
    expect((await call(alice, "/meal-plan/rules", "POST", { name: "Quick", slotIds: [breakfast!.id], weekdays: [1, 2], maxTotalMinutes: 20 })).status).toBe(201);

    const { mealPlan } = await exportOf(alice);
    expect(mealPlan!.slots.map((slot) => slot.name)).toEqual(view.plan.slots.map((slot) => slot.name));
    // A new plan starts with default rules; the one added here comes last
    expect(mealPlan!.rules.at(-1)).toMatchObject({ name: "Quick", slotIds: [breakfast!.id], weekdays: [1, 2], maxTotalMinutes: 20 });
    expect(mealPlan!.entries).toEqual([{ date: "2026-12-15", slotId: dinner!.id, title: "Pasta", recipeId: recipe.id, servings: 3, note: "Extra cheese", source: { type: "manual", ruleName: null } }]);
  });

  it("leaves out the household's plan, but still exports the personal one of a member", async () => {
    const { alice, bob } = await setup();
    const own = (await jsonOf(await call(alice, `/meal-plan${range}`))) as { plan: { slots: { id: string }[] } };
    await call(alice, "/meal-plan/entries", "POST", { date: "2026-12-15", slotId: own.plan.slots[0]!.id, title: "Alone" });
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: bob.id, timezone: "UTC" }).run();
    test.ctx.db.insert(householdMembers).values([alice, bob].map((member) => ({ householdId: "h", userId: member.id }))).run();
    const shared = (await jsonOf(await call(bob, `/meal-plan${range}`))) as { plan: { slots: { id: string }[] } };
    await call(bob, "/meal-plan/entries", "POST", { date: "2026-12-15", slotId: shared.plan.slots[0]!.id, title: "Together" });

    const data = await exportOf(alice);
    expect(data.mealPlan!.entries.map((entry) => entry.title)).toEqual(["Alone"]);
    expect(JSON.stringify(data)).not.toContain("Together");
    expect((await exportOf(bob)).mealPlan).toBeNull();
  });
});

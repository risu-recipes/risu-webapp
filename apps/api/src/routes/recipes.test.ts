import type { TestUser } from "../test/authHelpers";
import { gunzipSync } from "node:zlib";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdMembers, images, recipes, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { updateSettings } from "../lib/instance/settings";
import { createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold, leaveHousehold } from "../test/householdHelpers";
import { listen } from "../test/liveHelpers";
import { restoreClock, tick } from "../test/timing";

afterEach(restoreClock);

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const body = (overrides: Record<string, unknown> = {}) => ({ title: "Soup", language: "en", ...overrides });

/** The first user of a fresh instance is the admin, so every test starts by making one */
async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  const bob = await createTestUser(test.ctx);
  return { admin, alice, bob };
}

const get = (id: string, user?: TestUser) => request(app, `/api/v1/recipes/${id}`, { cookie: user?.cookie });
const put = (id: string, user: TestUser | undefined, payload: unknown) => request(app, `/api/v1/recipes/${id}`, { method: "PUT", body: payload, cookie: user?.cookie });
const remove = (id: string, user?: TestUser) => request(app, `/api/v1/recipes/${id}`, { method: "DELETE", cookie: user?.cookie });
const list = (user: TestUser | undefined, query = "") => request(app, `/api/v1/recipes${query}`, { cookie: user?.cookie });

describe("a missing recipe", () => {
  it("is not found for everyone alike, so it cannot be told from a private one", async () => {
    const { alice } = await setup();
    expect((await get("nope")).status).toBe(404);
    expect((await get("nope", alice)).status).toBe(404);
    expect(await jsonOf(await get("nope", alice))).toMatchObject({ error: "not_found" });
  });
});

describe("recipes as a visitor", () => {
  it("cannot read public recipes while public content is off", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    expect((await get(id)).status).toBe(404);
  });

  it("reads public recipes, not private or household ones, while public content is on", async () => {
    const { alice } = await setup();
    updateSettings(test.ctx, { publicContent: true });
    const pub = await createRecipe(app, alice, { visibility: "public" });
    const priv = await createRecipe(app, alice);
    const shared = await createRecipe(app, alice, { visibility: "household" });
    expect((await get(pub.id)).status).toBe(200);
    expect((await get(priv.id)).status).toBe(404);
    expect((await get(shared.id)).status).toBe(404);
  });

  it("lists public recipes with scope=public only while public content is on", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice, { visibility: "public" });
    await createRecipe(app, alice);
    expect((await list(undefined, "?scope=public")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    const page = await jsonOf(await list(undefined, "?scope=public"));
    expect(page.total).toBe(1);
    expect(page.items[0].rating).toBeNull();
    expect((await list(undefined, "?scope=mine")).status).toBe(401);
    expect((await list(undefined, "?scope=household")).status).toBe(401);
    expect((await list(undefined)).status).toBe(401);
  });

  it("cannot list or write, which needs an account", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    expect((await list(undefined)).status).toBe(401);
    expect((await request(app, "/api/v1/recipes", { method: "POST", body: body() })).status).toBe(401);
    expect((await put(id, undefined, body())).status).toBe(401);
    expect((await remove(id)).status).toBe(401);
  });
});

describe("recipes as a user", () => {
  it("reads public recipes and their own, not another user's private ones", async () => {
    const { alice, bob } = await setup();
    const pub = await createRecipe(app, bob, { visibility: "public" });
    const own = await createRecipe(app, alice);
    const bobPrivate = await createRecipe(app, bob);
    expect((await get(pub.id, alice)).status).toBe(200);
    expect((await get(own.id, alice)).status).toBe(200);
    expect((await get(bobPrivate.id, alice)).status).toBe(404);
  });

  it("reads public recipes even while public content is off", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, bob, { visibility: "public" });
    expect((await get(id, alice)).status).toBe(200);
  });

  it("lists their own recipes only, whatever the visibility of others", async () => {
    const { alice, bob } = await setup();
    await createRecipe(app, bob, { visibility: "public" });
    await createRecipe(app, bob);
    const own = await createRecipe(app, alice, { title: "Mine" });
    const page = await jsonOf(await list(alice));
    expect(page).toMatchObject({ total: 1, page: 1, pageSize: 50 });
    expect(page.items.map((item: { id: string }) => item.id)).toEqual([own.id]);
  });

  it("creates recipes of their own with any visibility, publishing included", async () => {
    const { alice } = await setup();
    for (const visibility of ["private", "household", "public"]) {
      const response = await request(app, "/api/v1/recipes", { method: "POST", body: body({ visibility }), cookie: alice.cookie });
      expect(response.status).toBe(201);
      expect(await jsonOf(response)).toMatchObject({ visibility, owner: { id: alice.id } });
    }
  });

  it("creates private recipes by default and ignores an owner, id or status in the body", async () => {
    const { alice, bob } = await setup();
    const response = await request(app, "/api/v1/recipes", {
      method: "POST",
      body: body({ id: "mine", ownerId: bob.id, owner: { id: bob.id }, createdBy: bob.id, status: "verified" }),
      cookie: alice.cookie,
    });
    const recipe = await jsonOf(response);
    expect(recipe).toMatchObject({ visibility: "private", owner: { id: alice.id } });
    expect(recipe.id).not.toBe("mine");
    expect(recipe).not.toHaveProperty("status");
  });

  it("edits and deletes their own recipes", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    const updated = await put(id, alice, body({ title: "Better soup", visibility: "public" }));
    expect(updated.status).toBe(200);
    expect(await jsonOf(updated)).toMatchObject({ title: "Better soup", visibility: "public" });
    expect((await remove(id, alice)).status).toBe(204);
    expect((await get(id, alice)).status).toBe(404);
  });

  it("cannot edit or delete another user's recipe: 403 when they can read it, 404 when not", async () => {
    const { alice, bob } = await setup();
    const pub = await createRecipe(app, bob, { visibility: "public" });
    const priv = await createRecipe(app, bob);
    expect((await put(pub.id, alice, body({ title: "Mine now" }))).status).toBe(403);
    expect((await remove(pub.id, alice)).status).toBe(403);
    expect((await put(priv.id, alice, body())).status).toBe(404);
    expect((await remove(priv.id, alice)).status).toBe(404);
    expect(await jsonOf(await get(pub.id, bob))).toMatchObject({ title: "Soup" });
  });

  it("keeps the owner and creation time when updating, whatever the body says", async () => {
    const { alice, bob } = await setup();
    const before = await jsonOf(await get((await createRecipe(app, alice)).id, alice));
    tick();
    const after = await jsonOf(await put(before.id, alice, body({ ownerId: bob.id, owner: { id: bob.id }, createdAt: "2000-01-01T00:00:00.000Z" })));
    expect(after.owner.id).toBe(alice.id);
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.updatedAt > before.updatedAt).toBe(true);
  });
});

describe("the size of a recipe", () => {
  /** Valid by the schema; about 260 bytes per ingredient */
  const ingredients = (groups: number) => Array.from({ length: groups }, () => ({ ingredients: Array.from({ length: 300 }, () => ({ name: "x".repeat(200) })) }));

  it("accepts a long recipe", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice, { ingredientCategories: ingredients(2) });
  });

  it("refuses a body over 1 MB with 413, on create and on update", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    const created = await request(app, "/api/v1/recipes", { method: "POST", body: body({ ingredientCategories: ingredients(20) }), cookie: alice.cookie });
    expect(created.status).toBe(413);
    expect(await jsonOf(created)).toMatchObject({ error: "payload_too_large" });
    const updated = await put(id, alice, body({ ingredientCategories: ingredients(20) }));
    expect(updated.status).toBe(413);
    expect(await jsonOf(updated)).toMatchObject({ error: "payload_too_large" });
    expect((await list(alice)).status).toBe(200);
    expect((await jsonOf(await list(alice))).items).toHaveLength(1);
  });
});

describe("recipes as an admin", () => {
  it("get no access to other users' private or household recipes", async () => {
    const { admin, alice } = await setup();
    const priv = await createRecipe(app, alice);
    const shared = await createRecipe(app, alice, { visibility: "household" });
    expect((await get(priv.id, admin)).status).toBe(404);
    expect((await get(shared.id, admin)).status).toBe(404);
    expect((await put(priv.id, admin, body())).status).toBe(404);
    expect((await remove(priv.id, admin)).status).toBe(404);
    expect((await list(admin, "?scope=household")).status).toBe(200);
    expect((await jsonOf(await list(admin))).total).toBe(0);
  });

  it("read public recipes but cannot edit or delete them", async () => {
    const { admin, alice } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    expect((await get(id, admin)).status).toBe(200);
    expect((await put(id, admin, body())).status).toBe(403);
    expect((await remove(id, admin)).status).toBe(403);
  });

  it("create, edit and publish their own recipes like anyone", async () => {
    const { admin } = await setup();
    const { id } = await createRecipe(app, admin);
    expect(await jsonOf(await put(id, admin, body({ visibility: "public" })))).toMatchObject({ visibility: "public" });
  });
});

describe("banned users", () => {
  it("get 403 everywhere", async () => {
    const { alice } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    expect((await get(id, banned)).status).toBe(403);
    expect((await list(banned)).status).toBe(403);
    expect((await list(banned, "?scope=public")).status).toBe(403);
    expect((await request(app, "/api/v1/recipes", { method: "POST", body: body(), cookie: banned.cookie })).status).toBe(403);
    expect((await put(id, banned, body())).status).toBe(403);
    expect((await remove(id, banned)).status).toBe(403);
  });
});

describe("public recipes of a banned owner", () => {
  const ban = (user: TestUser, banExpires: Date | null = null) =>
    test.ctx.db.$client.run("UPDATE user SET banned = 1, ban_expires = ? WHERE id = ?", [banExpires?.getTime() ?? null, user.id]);

  it("cannot be read, copied or saved by others, visitors included", async () => {
    const { alice, bob } = await setup();
    updateSettings(test.ctx, { publicContent: true });
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    ban(alice);
    expect((await get(id, bob)).status).toBe(404);
    expect((await get(id)).status).toBe(404);
    expect((await request(app, `/api/v1/recipes/${id}/copy`, { method: "POST", cookie: bob.cookie })).status).toBe(404);
    expect((await request(app, `/api/v1/recipes/${id}/save`, { method: "PUT", cookie: bob.cookie })).status).toBe(404);
  });

  it("can be read again when a temporary ban ends", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    ban(alice, new Date(Date.now() + 60_000));
    expect((await get(id, bob)).status).toBe(404);
    ban(alice, new Date(Date.now() - 1000));
    expect((await get(id, bob)).status).toBe(200);
  });

  it("stay readable once the owner's account is deleted (the placeholder owner is banned)", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    await deleteAccount(test.ctx, alice.id);
    expect((await get(id, bob)).status).toBe(200);
  });
});

describe("household visibility", () => {
  it("lets members read Household recipes, and nobody else", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    createHousehold(test.ctx, [alice, bob]);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    expect((await get(id, bob)).status).toBe(200);
    expect((await get(id, carol)).status).toBe(404);
    expect((await get(id)).status).toBe(404);
  });

  it("does not let members edit or delete", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    expect((await put(id, bob, body())).status).toBe(403);
    expect((await remove(id, bob)).status).toBe(403);
  });

  it("keeps private recipes private from members", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const { id } = await createRecipe(app, alice);
    expect((await get(id, bob)).status).toBe(404);
  });

  it("stops after a member leaves, and starts when someone joins", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    expect((await get(id, bob)).status).toBe(200);
    leaveHousehold(test.ctx, bob);
    expect((await get(id, bob)).status).toBe(404);
    test.ctx.db.insert(householdMembers).values({ householdId: "h", userId: bob.id }).run();
    expect((await get(id, bob)).status).toBe(200);
  });

  it("is not shared when the owner has no household", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [bob]);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    expect((await get(id, bob)).status).toBe(404);
  });
});

describe("GET /api/v1/library", () => {
  const library = (user: TestUser | undefined) => request(app, "/api/v1/library", { cookie: user?.cookie });
  const idsOf = (items: { id: string }[]) => items.map((item) => item.id).sort();

  it("answers visitors with 401", async () => {
    expect((await library(undefined)).status).toBe(401);
  });

  it("returns own, household and saved recipes in one response, each once, and nothing else", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    createHousehold(test.ctx, [alice, bob]);
    const mine = await createRecipe(app, alice);
    const hidden = await createRecipe(app, bob);
    const shared = await createRecipe(app, bob, { visibility: "household" });
    const pub = await createRecipe(app, bob, { visibility: "public" });
    const saved = await createRecipe(app, carol, { visibility: "public" });
    await createRecipe(app, carol, { visibility: "household" });
    await createRecipe(app, carol);
    expect((await request(app, `/api/v1/recipes/${saved.id}/save`, { method: "PUT", cookie: alice.cookie })).status).toBe(200);
    const body = await jsonOf(await library(alice));
    expect(idsOf(body.recipes)).toEqual([mine.id, shared.id, pub.id, saved.id].sort());
    expect(body.recipes.map((item: { id: string }) => item.id)).not.toContain(hidden.id);
    expect(body.stubs).toEqual([]);
  });

  it("holds summaries only: no ingredients or steps", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice);
    const [first] = (await jsonOf(await library(alice))).recipes;
    expect(first.title).toBeDefined();
    expect(first.ingredientCategories).toBeUndefined();
    expect(first.stepCategories).toBeUndefined();
  });

  it("answers 304 to its own ETag until something changes", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, alice);
    const again = (user: TestUser, etag: string) => request(app, "/api/v1/library", { cookie: user.cookie, headers: { "If-None-Match": etag } });
    const first = await library(alice);
    const etag = first.headers.get("ETag")!;
    expect(first.headers.get("Cache-Control")).toBe("private, no-cache");
    const unchanged = await again(alice, etag);
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe("");
    expect((await again(bob, etag)).status).toBe(200);
    await request(app, `/api/v1/recipes/${id}`, { method: "DELETE", cookie: alice.cookie });
    expect((await again(alice, etag)).status).toBe(200);
  });

  it("is compressed for clients that take gzip", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice);
    const plain = await library(alice);
    expect(plain.headers.get("Content-Encoding")).toBeNull();
    const zipped = await request(app, "/api/v1/library", { cookie: alice.cookie, headers: { "Accept-Encoding": "gzip" } });
    expect(zipped.headers.get("Content-Encoding")).toBe("gzip");
    expect(zipped.headers.get("Content-Type")).toContain("application/json");
    expect(JSON.parse(new TextDecoder().decode(gunzipSync(await zipped.arrayBuffer())))).toEqual(await jsonOf(plain));
  });

  it("is not limited to one page", async () => {
    const { alice } = await setup();
    for (let index = 0; index < 55; index++) {
      await createRecipe(app, alice, { title: `Recipe ${index}` });
    }
    expect((await jsonOf(await library(alice))).recipes).toHaveLength(55);
  });

  it("returns stubs for saved recipes that are gone or no longer public, unless the household still shows them", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    const gone = await createRecipe(app, carol, { visibility: "public" });
    const turnedPrivate = await createRecipe(app, carol, { visibility: "public" });
    const viaHousehold = await createRecipe(app, bob, { visibility: "public" });
    for (const recipe of [gone, turnedPrivate, viaHousehold]) {
      await request(app, `/api/v1/recipes/${recipe.id}/save`, { method: "PUT", cookie: alice.cookie });
    }
    createHousehold(test.ctx, [alice, bob]);
    test.ctx.db.update(recipes).set({ visibility: "household" }).where(eq(recipes.id, viaHousehold.id)).run();
    test.ctx.db.update(recipes).set({ visibility: "private" }).where(eq(recipes.id, turnedPrivate.id)).run();
    expect((await request(app, `/api/v1/recipes/${gone.id}`, { method: "DELETE", cookie: carol.cookie })).status).toBe(204);
    const body = await jsonOf(await library(alice));
    expect(idsOf(body.stubs)).toEqual([gone.id, turnedPrivate.id].sort());
    expect(idsOf(body.recipes)).toEqual([viaHousehold.id]);
  });

  it("matches the pages of scope=all plus scope=household", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    await createRecipe(app, alice);
    await createRecipe(app, bob, { visibility: "household" });
    const paged = [...(await jsonOf(await list(alice, "?scope=all"))).items, ...(await jsonOf(await list(alice, "?scope=household"))).items];
    const body = await jsonOf(await library(alice));
    expect(idsOf(body.recipes)).toEqual([...new Set(idsOf(paged))]);
  });
});

describe("GET /api/v1/recipes", () => {
  it("lists the Household and Public recipes of household members with scope=household", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    createHousehold(test.ctx, [alice, bob]);
    const shared = await createRecipe(app, bob, { visibility: "household" });
    const pub = await createRecipe(app, bob, { visibility: "public" });
    await createRecipe(app, bob);
    await createRecipe(app, carol, { visibility: "household" });
    const ids = (await jsonOf(await list(alice, "?scope=household"))).items.map((item: { id: string }) => item.id).sort();
    expect(ids).toEqual([shared.id, pub.id].sort());
  });

  it("lists of a banned household member only what can be opened: their Household recipes, not their Public ones", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const shared = await createRecipe(app, bob, { visibility: "household" });
    const pub = await createRecipe(app, bob, { visibility: "public" });
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, bob.id)).run();
    expect([(await get(shared.id, alice)).status, (await get(pub.id, alice)).status]).toEqual([200, 404]);
    expect((await jsonOf(await list(alice, "?scope=household"))).items.map((item: { id: string }) => item.id)).toEqual([shared.id]);
    expect((await jsonOf(await request(app, "/api/v1/library", { cookie: alice.cookie }))).recipes.map((item: { id: string }) => item.id)).toEqual([shared.id]);
  });

  it("lists everyone's public recipes with scope=public, not private or household ones", async () => {
    const { alice, bob } = await setup();
    const mine = await createRecipe(app, alice, { visibility: "public", title: "B" });
    const theirs = await createRecipe(app, bob, { visibility: "public", title: "A" });
    await createRecipe(app, bob);
    await createRecipe(app, bob, { visibility: "household" });
    await createRecipe(app, alice, { visibility: "household" });
    const page = await jsonOf(await list(alice, "?scope=public&sort=title"));
    expect(page.items.map((item: { id: string }) => item.id)).toEqual([theirs.id, mine.id]);
    expect(page.total).toBe(2);
  });

  it("shows public recipes of deleted users as by the deleted user", async () => {
    const { alice, bob } = await setup();
    await createRecipe(app, bob, { visibility: "public" });
    await deleteAccount(test.ctx, bob.id);
    const page = await jsonOf(await list(alice, "?scope=public"));
    expect(page.items).toHaveLength(1);
    expect(page.items[0].owner).toEqual({ id: "deleted-user", username: "deleted-user", displayName: "Deleted user" });
  });

  it("is empty with scope=household without a household", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice, { visibility: "household" });
    expect(await jsonOf(await list(alice, "?scope=household"))).toEqual({ items: [], total: 0, page: 1, pageSize: 50 });
  });

  it("returns summaries without ingredients, steps, note and sources", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice, { note: "n", sources: [{ name: "Book", url: "" }], stepCategories: [{ steps: [{ text: "Stir" }] }] });
    const [item] = (await jsonOf(await list(alice))).items;
    expect(item).toMatchObject({ title: "Soup", totalTime: 0, owner: { id: alice.id } });
    for (const key of ["ingredientCategories", "stepCategories", "note", "sources"]) {
      expect(item).not.toHaveProperty(key);
    }
  });

  it("sorts by newest, title and total time", async () => {
    const { alice } = await setup();
    const slow = await createRecipe(app, alice, { title: "banana", prepTime: 600, cookingTime: 3000 });
    tick();
    const quick = await createRecipe(app, alice, { title: "Cherry", prepTime: 60 });
    tick();
    const middle = await createRecipe(app, alice, { title: "apple", cookingTime: 900 });
    const order = async (sort: string) => (await jsonOf(await list(alice, `?sort=${sort}`))).items.map((item: { id: string }) => item.id);
    expect(await order("newest")).toEqual([middle.id, quick.id, slow.id]);
    expect(await order("title")).toEqual([middle.id, slow.id, quick.id]);
    expect(await order("totalTime")).toEqual([quick.id, middle.id, slow.id]);
    // Recipes without any time are unknown, not the quickest: they come last
    const unset = await createRecipe(app, alice, { title: "Zucchini" });
    expect(await order("totalTime")).toEqual([quick.id, middle.id, slow.id, unset.id]);
  });

  it("pages", async () => {
    const { alice } = await setup();
    for (const title of ["a", "b", "c"]) {
      await createRecipe(app, alice, { title });
    }
    const second = await jsonOf(await list(alice, "?sort=title&pageSize=2&page=2"));
    expect(second).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(second.items.map((item: { title: string }) => item.title)).toEqual(["c"]);
  });

  it("rejects a bad query", async () => {
    const { alice } = await setup();
    for (const query of ["?sort=popular", "?scope=nope", "?scope=household&source=other", "?page=0", "?pageSize=100000"]) {
      const response = await list(alice, query);
      expect(response.status).toBe(400);
      expect(await jsonOf(response)).toMatchObject({ error: "validation_failed" });
    }
  });
});

describe("the recipe", () => {
  it("has the documented shape", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, {
      description: "Warm",
      difficulty: 2,
      rating: 4,
      prepTime: 600,
      cookingTime: 900,
      amountsTo: { amount: 4, unit: "servings" },
      ingredientCategories: [{ name: "Main", ingredients: [{ id: "i1", name: "Water", amount: 1, unit: "l", scales: true, info: "cold" }] }],
      stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil", ingredientRefs: ["i1"] }] }],
      note: "Salt it",
      sources: [{ name: "Gran", url: "" }],
    });
    expect(await jsonOf(await get(id, alice))).toEqual({
      id,
      owner: { id: alice.id, username: expect.any(String), displayName: expect.any(String) },
      title: "Soup",
      description: "Warm",
      language: "en",
      visibility: "private",
      difficulty: 2,
      rating: 4,
      prepTime: 600,
      cookingTime: 900,
      totalTime: 1500,
      amountsTo: { amount: 4, unit: "servings" },
      ingredientCategories: [{ name: "Main", ingredients: [{ id: "i1", name: "Water", amount: 1, unit: "l", scales: true, info: "cold" }] }],
      stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil", ingredientRefs: ["i1"] }] }],
      note: "Salt it",
      sources: [{ name: "Gran", url: "" }],
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      hasCover: false,
      coverPosition: { x: 50, y: 50 },
      stepPictureIds: [],
      imageVersion: 0,
      categoryIds: [],
      ingredientFoods: expect.any(Object),
      // Water has no calories, so there is nothing to estimate
      nutrition: null,
      myCopyId: null,
      labelIds: [],
      lastCookedAt: null,
      saved: false,
      basedOn: null,
      community: { average: null, count: 0, mine: null },
    });
  });

  it("has a nutrition estimate per serving when enough of it is linked, which lists leave out", async () => {
    const { alice } = await setup();
    const ingredients = [
      { name: "Flour", amount: 500, unit: "g" },
      { name: "Eggs", amount: 2, unit: "" },
      { name: "Salt", amount: 0, unit: "" },
    ];
    const { id } = await createRecipe(app, alice, { amountsTo: { amount: 4, unit: "servings" }, ingredientCategories: [{ ingredients }] });
    // 500 g flour (364 kcal per 100 g) and two eggs of 50 g (143 kcal per 100 g), for four
    expect((await jsonOf(await get(id, alice))).nutrition).toEqual({
      per: "serving",
      values: { kcal: 490, protein: 16, fat: 3.6, saturatedFat: 1, carbs: 96, sugar: 0.4, fibre: 3.4, salt: 0.1 },
      counted: 2,
      total: 2,
    });
    expect((await jsonOf(await list(alice))).items[0]).not.toHaveProperty("nutrition");

    // A spoon of something unknown is left out of the count; a jar of it holds the estimate back
    await put(id, alice, body({ amountsTo: { amount: 4, unit: "servings" }, ingredientCategories: [{ ingredients: [...ingredients, { name: "Zorblax", amount: 2, unit: "tbsp" }] }] }));
    expect((await jsonOf(await get(id, alice))).nutrition).toMatchObject({ counted: 2, total: 2 });
    await put(id, alice, body({ amountsTo: { amount: 4, unit: "servings" }, ingredientCategories: [{ ingredients: [...ingredients, { name: "Zorblax", amount: 2, unit: "jars" }] }] }));
    expect((await jsonOf(await get(id, alice))).nutrition).toBeNull();
  });

  it("names the owner by display name, falling back to the account name", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    expect((await jsonOf(await get(id, alice))).owner.displayName).toBe(alice.email.split("@")[0]);
    test.ctx.db.$client.run("UPDATE user SET display_name = 'Alice A.' WHERE id = ?", [alice.id]);
    expect((await jsonOf(await get(id, alice))).owner.displayName).toBe("Alice A.");
  });

  it("shows the rating to the owner only", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public", rating: 5 });
    expect((await jsonOf(await get(id, alice))).rating).toBe(5);
    expect((await jsonOf(await get(id, bob))).rating).toBeNull();
    expect((await jsonOf(await list(alice))).items[0].rating).toBe(5);
  });
});

describe("step ids", () => {
  const steps = (recipe: { stepCategories: { steps: { id: string; text: string }[] }[] }) => recipe.stepCategories.flatMap((group) => group.steps);

  it("are generated when missing, so older recipes and imports load", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { stepCategories: [{ steps: [{ text: "One" }, { text: "Two" }] }, { name: "Sauce", steps: [{ text: "Three" }] }] });
    const ids = steps(await jsonOf(await get(id, alice))).map((step) => step.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids.every(Boolean)).toBe(true);
  });

  it("stay the same across reads and updates that send them back", async () => {
    const { alice } = await setup();
    const created = await jsonOf(await get((await createRecipe(app, alice, { stepCategories: [{ steps: [{ text: "One" }, { text: "Two" }] }] })).id, alice));
    const [one, two] = steps(created);
    const reordered = { ...created, stepCategories: [{ name: "", steps: [two, { ...one, text: "One, edited" }] }] };
    const updated = await jsonOf(await put(created.id, alice, reordered));
    expect(steps(updated)).toEqual([two, { ...one, text: "One, edited" }]);
    expect(steps(await jsonOf(await get(created.id, alice)))).toEqual(steps(updated));
  });

  it("get fresh ids for steps added in an update, and keep the others", async () => {
    const { alice } = await setup();
    const created = await jsonOf(await get((await createRecipe(app, alice, { stepCategories: [{ steps: [{ text: "One" }] }] })).id, alice));
    const [one] = steps(created);
    const updated = await jsonOf(await put(created.id, alice, { ...created, stepCategories: [{ steps: [one, { text: "New" }] }] }));
    const [kept, added] = steps(updated);
    expect(kept.id).toBe(one.id);
    expect(added.id).toBeTruthy();
    expect(added.id).not.toBe(one.id);
  });

  it("stay with their place when an update sends the steps without ids, so their pictures stay", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { stepCategories: [{ steps: [{ id: "s1", text: "One" }, { id: "s2", text: "Two" }] }] });
    test.ctx.db.insert(images).values({ id: crypto.randomUUID(), ownerType: "recipe", ownerId: id, kind: "step", stepId: "s1", path: `recipes/${id}/steps/s1.webp`, sizeBytes: 1, updatedAt: new Date() }).run();
    const read = await jsonOf(await get(id, alice));
    const updated = await jsonOf(await put(id, alice, { ...read, stepCategories: [{ steps: [{ text: "One, shorter" }, { text: "Two, shorter" }] }] }));
    expect(steps(updated).map((step: { id: string }) => step.id)).toEqual(["s1", "s2"]);
    expect(updated.stepPictureIds).toEqual(["s1"]);
  });

  it("must be unique within a recipe", async () => {
    const { alice } = await setup();
    const response = await request(app, "/api/v1/recipes", {
      method: "POST",
      body: body({ stepCategories: [{ steps: [{ id: "a", text: "1" }, { id: "a", text: "2" }] }] }),
      cookie: alice.cookie,
    });
    expect(response.status).toBe(400);
  });
});

describe("saving over a newer version", () => {
  it("is refused with recipe_changed when the recipe changed since the edit started, and changes nothing", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    const read = await jsonOf(await get(id, alice));
    const first = await put(id, alice, { ...read, title: "Soup from the phone", baseUpdatedAt: read.updatedAt });
    expect(first.status).toBe(200);
    const saved = await jsonOf(first);
    expect(Date.parse(saved.updatedAt)).toBeGreaterThan(Date.parse(read.updatedAt));
    const stale = await put(id, alice, { ...read, title: "Soup from the laptop", baseUpdatedAt: read.updatedAt });
    expect(stale.status).toBe(409);
    expect((await jsonOf(stale)).error).toBe("recipe_changed");
    expect((await jsonOf(await get(id, alice))).title).toBe("Soup from the phone");
    // From the version just saved it goes through again
    expect((await put(id, alice, { ...saved, title: "Soup, again", baseUpdatedAt: saved.updatedAt })).status).toBe(200);
  });

  it("keeps the pictures of steps another device added", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice, { stepCategories: [{ steps: [{ id: "s1", text: "One" }] }] });
    const stale = await jsonOf(await get(id, alice));
    const withStep = await put(id, alice, { ...stale, stepCategories: [{ steps: [{ id: "s1", text: "One" }, { id: "s2", text: "Two" }] }], baseUpdatedAt: stale.updatedAt });
    expect(withStep.status).toBe(200);
    test.ctx.db.insert(images).values({ id: crypto.randomUUID(), ownerType: "recipe", ownerId: id, kind: "step", stepId: "s2", path: `recipes/${id}/steps/s2.webp`, sizeBytes: 1, updatedAt: new Date() }).run();
    expect((await put(id, alice, { ...stale, title: "Renamed", baseUpdatedAt: stale.updatedAt })).status).toBe(409);
    expect((await jsonOf(await get(id, alice))).stepPictureIds).toEqual(["s2"]);
  });

  it("is not checked without a base version, and a bad one is a validation error", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    const read = await jsonOf(await get(id, alice));
    expect((await put(id, alice, { ...read, title: "One" })).status).toBe(200);
    expect((await put(id, alice, { ...read, title: "Two" })).status).toBe(200);
    expect((await put(id, alice, { ...read, baseUpdatedAt: "yesterday" })).status).toBe(400);
  });
});

describe("validation", () => {
  it("answers validation_failed with the issues", async () => {
    const { alice } = await setup();
    const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "", language: "english", rating: 9 }, cookie: alice.cookie });
    expect(response.status).toBe(400);
    const error = await jsonOf(response);
    expect(error.error).toBe("validation_failed");
    expect(error.issues.map((issue: { path: string[] }) => issue.path[0]).sort()).toEqual(["language", "rating", "title"]);
  });

  it("rejects a missing language and a body that is not JSON", async () => {
    const { alice } = await setup();
    const missing = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "Soup" }, cookie: alice.cookie });
    expect((await jsonOf(missing)).issues).toEqual([expect.objectContaining({ path: ["language"] })]);
    const garbage = await app.request("/api/v1/recipes", { method: "POST", headers: { "cookie": alice.cookie, "content-type": "application/json" }, body: "{nope" });
    expect(garbage.status).toBe(400);
  });

  it("applies to updates too, and changes nothing", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    expect((await put(id, alice, body({ visibility: "everyone" }))).status).toBe(400);
    expect((await jsonOf(await get(id, alice))).visibility).toBe("private");
  });
});

describe("live updates", () => {
  it("tell the owner's devices about every change, and that a deleted recipe was deleted", async () => {
    const { alice } = await setup();
    const events = listen(test.ctx, [userTopic(alice.id)]);
    const { id } = await createRecipe(app, alice);
    await put(id, alice, body({ title: "Changed" }));
    await remove(id, alice);
    expect(events.map((event) => event.payload)).toEqual([{ resource: "recipe", id }, { resource: "recipe", id }, { resource: "recipe", id, deleted: true }]);
    expect(events.every((event) => event.type === "changed")).toBe(true);
  });

  it("reach the household for Household and Public recipes, not Private ones", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const events = listen(test.ctx, [householdTopic("h")]);
    await createRecipe(app, alice);
    expect(events).toHaveLength(0);
    const shared = await createRecipe(app, alice, { visibility: "household" });
    await createRecipe(app, alice, { visibility: "public" });
    expect(events).toHaveLength(2);
    expect(events[0].payload).toEqual({ resource: "recipe", id: shared.id });
  });

  it("reach the household when a recipe stops being shared with it", async () => {
    const { alice, bob } = await setup();
    createHousehold(test.ctx, [alice, bob]);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    const events = listen(test.ctx, [householdTopic("h")]);
    await put(id, alice, body({ visibility: "private" }));
    expect(events).toHaveLength(1);
  });

  it("are not sent for failed requests", async () => {
    const { alice, bob } = await setup();
    const { id } = await createRecipe(app, alice, { visibility: "public" });
    const events = listen(test.ctx, [userTopic(alice.id)]);
    await put(id, bob, body());
    await remove(id, bob);
    await put(id, alice, body({ title: "" }));
    expect(events).toHaveLength(0);
  });
});

describe("deleting a recipe", () => {
  it("removes its images too", async () => {
    const { alice } = await setup();
    const { id } = await createRecipe(app, alice);
    await test.ctx.images.save({ kind: "cover", recipeId: id }, new Uint8Array([1]), "image/webp");
    expect(await test.ctx.storage.get(`recipes/${id}/cover.webp`)).not.toBeNull();
    await remove(id, alice);
    expect(await test.ctx.storage.get(`recipes/${id}/cover.webp`)).toBeNull();
    expect(test.ctx.db.select().from(recipes).all()).toHaveLength(0);
  });
});

describe("admin counts", () => {
  it("count recipes per user and in total, never their content", async () => {
    const { admin, alice, bob } = await setup();
    await createRecipe(app, alice);
    await createRecipe(app, alice, { visibility: "public" });
    await createRecipe(app, bob);
    const users = await jsonOf(await request(app, "/api/v1/admin/users", { cookie: admin.cookie }));
    const counts = Object.fromEntries(users.items.map((item: { id: string; recipeCount: number }) => [item.id, item.recipeCount]));
    expect(counts).toEqual({ [admin.id]: 0, [alice.id]: 2, [bob.id]: 1 });
    expect(await jsonOf(await request(app, "/api/v1/admin/overview", { cookie: admin.cookie }))).toMatchObject({ recipes: 3 });
  });
});

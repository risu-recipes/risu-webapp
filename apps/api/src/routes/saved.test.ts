import type { Page } from "@risu/shared/admin";
import type { LiveEvent } from "@risu/shared/live";
import type { Recipe, RecipeStub, RecipeSummary, SavedRecipe } from "@risu/shared/recipe";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { images, publicRequests, recipes, savedRecipes, userRecipeLabels, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { canLabel } from "../lib/recipes/permissions";
import { createTestUser, jsonOf, request, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { photoWithGps } from "../test/images";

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

async function upload(user: TestUser, path: string, bytes: Uint8Array) {
  const response = await app.request(`/api/v1${path}`, { method: "PUT", headers: { "origin": testOrigin, "content-type": "image/jpeg", "cookie": user.cookie }, body: bytes });
  expect(response.status).toBe(200);
}

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const fan = await createTestUser(test.ctx);
  const other = await createTestUser(test.ctx);
  return { admin, owner, fan, other };
}

async function createRecipe(user: TestUser, title: string, visibility = "public", extra: Record<string, unknown> = {}): Promise<Recipe> {
  const response = await call(user, "/recipes", "POST", {
    title,
    language: "en",
    visibility,
    amountsTo: { amount: 2, unit: "servings" },
    ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Water", amount: 1, unit: "l" }] }],
    stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil" }, { id: "s2", text: "Stir" }] }],
    ...extra,
  });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const setVisibility = async (user: TestUser, recipe: Recipe, visibility: string) => {
  const { id: _id, owner: _owner, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = recipe;
  const response = await call(user, `/recipes/${recipe.id}`, "PUT", { ...input, visibility });
  expect(response.status).toBe(200);
};

const library = async (user: TestUser, query = "") => (await jsonOf(await call(user, `/recipes?scope=all${query}`))) as Page<RecipeSummary | RecipeStub>;
const titles = (page: Page<RecipeSummary | RecipeStub>) => page.items.map((item) => item.title);

function listen(topic: string) {
  const events: LiveEvent[] = [];
  const unsubscribe = test.ctx.live.hub.subscribe([topic], { onEvent: (event) => events.push(event), onClose: () => {} });
  return { events, unsubscribe };
}

describe("saving", () => {
  it("works for someone else's public recipe and shows up in the recipe", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    expect((await jsonOf(await call(fan, `/recipes/${recipe.id}`))).saved).toBe(false);
    const response = await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).saved).toBe(true);
    expect((await jsonOf(await call(fan, `/recipes/${recipe.id}`))).saved).toBe(true);
    // Saving again changes nothing
    expect((await call(fan, `/recipes/${recipe.id}/save`, "PUT")).status).toBe(200);
    expect(test.ctx.db.select().from(savedRecipes).all()).toHaveLength(1);
    // Only the saver sees the flag
    expect((await jsonOf(await call(owner, `/recipes/${recipe.id}`))).saved).toBe(false);
  });

  it("is refused for own, private and household recipes", async () => {
    const { owner, fan } = await setup();
    const own = await createRecipe(owner, "Own");
    const priv = await createRecipe(owner, "Private", "private");
    const household = await createRecipe(owner, "Household", "household");
    expect((await call(owner, `/recipes/${own.id}/save`, "PUT")).status).toBe(400);
    expect((await call(fan, `/recipes/${priv.id}/save`, "PUT")).status).toBe(404);
    expect((await call(fan, `/recipes/${household.id}/save`, "PUT")).status).toBe(404);
    expect((await call(fan, "/recipes/nope/save", "PUT")).status).toBe(404);
  });

  it("is refused for a household recipe of a member, who can read it", async () => {
    const { owner, fan } = await setup();
    await call(owner, "/household", "POST", { name: "Home" });
    const invite = (await jsonOf(await call(owner, "/household/invites", "POST", { userId: fan.id }))).invite;
    await call(fan, `/household/invites/${invite.id}/accept`, "POST", { confirm: true });
    const household = await createRecipe(owner, "Household", "household");
    expect((await call(fan, `/recipes/${household.id}`)).status).toBe(200);
    expect((await call(fan, `/recipes/${household.id}/save`, "PUT")).status).toBe(400);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const recipe = await createRecipe(owner, "Soup");
    expect((await call(undefined, `/recipes/${recipe.id}/save`, "PUT")).status).toBe(401);
    expect((await call(undefined, `/recipes/${recipe.id}/save`, "DELETE")).status).toBe(401);
    expect((await call(undefined, "/saved")).status).toBe(401);
    expect((await call(banned, `/recipes/${recipe.id}/save`, "PUT")).status).toBe(403);
    expect((await call(banned, "/saved")).status).toBe(403);
  });

  it("can be undone, also twice", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    expect((await call(fan, `/recipes/${recipe.id}/save`, "DELETE")).status).toBe(204);
    expect((await call(fan, `/recipes/${recipe.id}/save`, "DELETE")).status).toBe(204);
    expect((await jsonOf(await call(fan, "/saved"))).items).toEqual([]);
    expect(titles(await library(fan))).toEqual([]);
  });

  it("tells the saver's devices", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    const { events, unsubscribe } = listen(userTopic(fan.id));
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await call(fan, `/recipes/${recipe.id}/save`, "DELETE");
    expect(events.map((event) => event.payload)).toEqual([{ resource: "recipe", id: recipe.id }, { resource: "recipe", id: recipe.id }]);
    unsubscribe();
  });

  it("tells savers when the owner changes or deletes the recipe while it is or was public", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    const { events, unsubscribe } = listen(userTopic(fan.id));
    await setVisibility(owner, recipe, "private");
    expect(events).toHaveLength(1);
    // Edits, pictures and the delete of a recipe the saver cannot read stay quiet
    await setVisibility(owner, recipe, "household");
    await upload(owner, `/recipes/${recipe.id}/cover`, await photoWithGps(400, 300));
    await call(owner, `/recipes/${recipe.id}`, "DELETE");
    expect(events).toHaveLength(1);
    unsubscribe();
  });

  it("tells savers when a recipe turns public again and when a public one is deleted", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await setVisibility(owner, recipe, "private");
    const { events, unsubscribe } = listen(userTopic(fan.id));
    await setVisibility(owner, recipe, "public");
    await call(owner, `/recipes/${recipe.id}`, "DELETE");
    expect(events).toHaveLength(2);
    unsubscribe();
  });
});

describe("the main list", () => {
  it("holds own and saved recipes, filterable by source", async () => {
    const { owner, fan } = await setup();
    const theirs = await createRecipe(owner, "Theirs");
    await createRecipe(fan, "Mine");
    await createRecipe(owner, "Not saved");
    await call(fan, `/recipes/${theirs.id}/save`, "PUT");
    const all = await library(fan, "&sort=title");
    expect(titles(all)).toEqual(["Mine", "Theirs"]);
    expect(all.total).toBe(2);
    const saved = all.items.find((item) => item.title === "Theirs") as RecipeSummary;
    expect(saved.owner.id).toBe(owner.id);
    expect(titles(await library(fan, "&source=own"))).toEqual(["Mine"]);
    expect(titles(await library(fan, "&source=saved"))).toEqual(["Theirs"]);
    // The plain "mine" list stays as it was
    const mine = (await jsonOf(await call(fan, "/recipes?scope=mine"))) as Page<RecipeSummary>;
    expect(mine.items.map((item) => item.title)).toEqual(["Mine"]);
  });

  it("needs an account", async () => {
    expect((await call(undefined, "/recipes?scope=all")).status).toBe(401);
  });

  it("shows stubs for recipes that were deleted or made private, after the real ones", async () => {
    const { owner, fan } = await setup();
    const kept = await createRecipe(owner, "Kept");
    const hidden = await createRecipe(owner, "Hidden");
    const deleted = await createRecipe(owner, "Deleted");
    for (const recipe of [kept, hidden, deleted]) {
      await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    }
    await createRecipe(fan, "Zucchini");
    await setVisibility(owner, hidden, "private");
    await call(owner, `/recipes/${deleted.id}`, "DELETE");

    const all = await library(fan, "&sort=title");
    expect(titles(all)).toEqual(["Kept", "Zucchini", "Deleted", "Hidden"]);
    expect(all.total).toBe(4);
    const stub = all.items[2] as RecipeStub;
    expect(stub).toEqual({ id: deleted.id, title: "Deleted", owner: { id: owner.id, username: expect.any(String), displayName: expect.any(String) }, available: false, savedAt: expect.any(String), deletedAt: expect.any(String) });
    expect(Object.keys(all.items[3]).sort()).toEqual(["available", "deletedAt", "id", "owner", "savedAt", "title"]);
    expect((all.items[3] as RecipeStub).deletedAt).toBeNull();
    // Pages continue into the stubs
    expect(titles(await library(fan, "&sort=title&pageSize=3&page=2"))).toEqual(["Hidden"]);
    expect(titles(await library(fan, "&sort=title&pageSize=3"))).toEqual(["Kept", "Zucchini", "Deleted"]);
    // No stubs for own recipes only or with a category or label filter
    expect(titles(await library(fan, "&source=own"))).toEqual(["Zucchini"]);
    expect(titles(await library(fan, "&label=nope"))).toEqual([]);
    expect(titles(await library(fan, "&source=saved"))).toEqual(["Kept", "Deleted", "Hidden"]);
  });

  it("brings an entry back when the owner makes the recipe public again", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await setVisibility(owner, recipe, "private");
    expect(((await library(fan)).items[0] as RecipeStub).available).toBe(false);
    await setVisibility(owner, recipe, "public");
    expect((await library(fan)).items[0]).toMatchObject({ id: recipe.id, title: "Soup" });
    expect((await library(fan)).items[0]).not.toHaveProperty("available");
  });

  it("keeps the last public title when a rename makes the recipe private in the same save", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    const { id: _id, owner: _o, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = recipe;
    await call(owner, `/recipes/${recipe.id}`, "PUT", { ...input, title: "Better soup", visibility: "private" });
    expect(titles(await library(fan))).toEqual(["Soup"]);
  });

  it("does not learn a title the owner gives the recipe while it is private", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await setVisibility(owner, recipe, "private");
    const { id: _id, owner: _o, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = recipe;
    await call(owner, `/recipes/${recipe.id}`, "PUT", { ...input, title: "Secret soup", visibility: "private" });
    expect(titles(await library(fan))).toEqual(["Soup"]);
    expect(test.ctx.db.select({ title: savedRecipes.title }).from(savedRecipes).all()).toEqual([{ title: "Soup" }]);
  });

  it("stays after the owner's account is deleted, shown as deleted user", async () => {
    const { owner, fan } = await setup();
    const hidden = await createRecipe(owner, "Hidden");
    const open = await createRecipe(owner, "Open");
    await call(fan, `/recipes/${hidden.id}/save`, "PUT");
    await call(fan, `/recipes/${open.id}/save`, "PUT");
    await setVisibility(owner, hidden, "private");
    await deleteAccount(test.ctx, owner.id);
    const all = await library(fan, "&sort=title");
    expect(all.items.map((item) => [item.title, item.owner.displayName])).toEqual([["Open", "Deleted user"], ["Hidden", "Deleted user"]]);
    const items = (await jsonOf(await call(fan, "/saved"))).items as SavedRecipe[];
    expect(items.map((item) => item.available)).toEqual([true, false]);
    // The private recipe went with the account
    expect(items.map((item) => item.deletedAt === null)).toEqual([true, false]);
  });

  it("loses the user's entries with their account", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await deleteAccount(test.ctx, fan.id);
    expect(test.ctx.db.select().from(savedRecipes).all()).toEqual([]);
  });
});

describe("GET /api/v1/saved", () => {
  it("lists entries with availability and the last request", async () => {
    const { owner, fan } = await setup();
    const a = await createRecipe(owner, "A");
    const b = await createRecipe(owner, "B");
    await call(fan, `/recipes/${a.id}/save`, "PUT");
    await call(fan, `/recipes/${b.id}/save`, "PUT");
    await setVisibility(owner, b, "private");
    await call(fan, `/saved/${b.id}/request-public`, "POST");
    const items = (await jsonOf(await call(fan, "/saved"))).items as SavedRecipe[];
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.recipeId === a.id)).toMatchObject({ title: "A", available: true, requestedAt: null, deletedAt: null, owner: { id: owner.id } });
    expect(items.find((item) => item.recipeId === b.id)).toMatchObject({ title: "B", available: false, requestedAt: expect.any(String), deletedAt: null });
  });

  it("shows a recipe of a banned owner as not available", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "A");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, owner.id)).run();
    const items = (await jsonOf(await call(fan, "/saved"))).items as SavedRecipe[];
    expect(items).toEqual([expect.objectContaining({ recipeId: recipe.id, available: false, owner: expect.objectContaining({ id: owner.id }) })]);
  });

  it("says whether asking the owner to make it public can change anything", async () => {
    const { owner, fan } = await setup();
    const open = await createRecipe(owner, "Open");
    const hidden = await createRecipe(owner, "Hidden");
    const gone = await createRecipe(owner, "Gone");
    for (const recipe of [open, hidden, gone]) {
      await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    }
    await setVisibility(owner, hidden, "private");
    await call(owner, `/recipes/${gone.id}`, "DELETE");
    const askable = async () => Object.fromEntries(((await jsonOf(await call(fan, "/saved"))).items as SavedRecipe[]).map((item) => [item.title, item.askable]));
    expect(await askable()).toEqual({ Open: false, Hidden: true, Gone: false });
    // Public again but hidden while the owner is suspended: a request would ask for what is already done
    await setVisibility(owner, hidden, "public");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    expect(await askable()).toMatchObject({ Hidden: false });
  });

  it("takes as many queries for many entries as for one", async () => {
    const { owner, fan } = await setup();
    const queriesFor = async () => {
      const prepare = spyOn(test.ctx.db.$client, "prepare");
      expect((await call(fan, "/saved")).status).toBe(200);
      const total = prepare.mock.calls.length;
      prepare.mockRestore();
      return total;
    };
    await call(fan, `/recipes/${(await createRecipe(owner, "A")).id}/save`, "PUT");
    const one = await queriesFor();
    for (const title of ["B", "C", "D"]) {
      await call(fan, `/recipes/${(await createRecipe(owner, title)).id}/save`, "PUT");
    }
    expect(await queriesFor()).toBe(one);
  });

  it("says when the owner deleted the recipe, for every saver", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await call(other, `/recipes/${recipe.id}/save`, "PUT");
    const before = Date.now();
    await call(owner, `/recipes/${recipe.id}`, "DELETE");
    for (const saver of [fan, other]) {
      const [item] = (await jsonOf(await call(saver, "/saved"))).items as SavedRecipe[];
      expect(item).toMatchObject({ recipeId: recipe.id, available: false });
      expect(new Date(item!.deletedAt!).getTime()).toBeGreaterThanOrEqual(before - 1000);
    }
  });
});

describe("request to make a recipe public again", () => {
  async function unavailable() {
    const users = await setup();
    const recipe = await createRecipe(users.owner, "Soup");
    await call(users.fan, `/recipes/${recipe.id}/save`, "PUT");
    await setVisibility(users.owner, recipe, "private");
    return { ...users, recipe };
  }

  it("is recorded for the owner", async () => {
    const { owner, fan, recipe } = await unavailable();
    const response = await call(fan, `/saved/${recipe.id}/request-public`, "POST");
    expect(response.status).toBe(201);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([expect.objectContaining({ userId: fan.id, recipeId: recipe.id, ownerId: owner.id })]);
  });

  it("is allowed once a week per recipe", async () => {
    const { fan, recipe } = await unavailable();
    await call(fan, `/saved/${recipe.id}/request-public`, "POST");
    const again = await call(fan, `/saved/${recipe.id}/request-public`, "POST");
    expect(again.status).toBe(429);
    expect((await jsonOf(again)).error).toBe("rate_limited");
    expect(Number(again.headers.get("retry-after"))).toBeGreaterThan(6 * 24 * 60 * 60);
    test.ctx.db.update(publicRequests).set({ requestedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).run();
    expect((await call(fan, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(201);
  });

  it("needs a saved entry that is no longer available", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    expect((await call(fan, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(404);
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    expect((await call(fan, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(409);
    await setVisibility(owner, recipe, "private");
    expect((await call(other, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(404);
    expect((await call(undefined, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(401);
  });

  it("is refused for a public recipe that is only hidden because its owner is suspended, and tells nobody", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    expect((await call(fan, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(409);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([]);
  });

  it("is 404 for a recipe the owner deleted", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await call(owner, `/recipes/${recipe.id}`, "DELETE");
    expect((await call(fan, `/saved/${recipe.id}/request-public`, "POST")).status).toBe(404);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([]);
  });
});

describe("labels on saved recipes", () => {
  it("can be set by the saver, who alone sees them", async () => {
    const { admin, owner, fan, other } = await setup();
    const label = (await jsonOf(await call(admin, "/labels"))).items?.[0] ?? (await jsonOf(await call(admin, "/labels")))[0];
    const labelId = (label as { id: string }).id;
    const recipe = await createRecipe(owner, "Soup");
    const before = await call(fan, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [labelId] });
    expect(before.status).toBe(403);
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    const labelled = await call(fan, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [labelId] });
    expect(labelled.status).toBe(200);
    expect((await jsonOf(labelled)).labelIds).toEqual([labelId]);
    expect((await jsonOf(await call(owner, `/recipes/${recipe.id}`))).labelIds).toEqual([]);
    expect((await call(other, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [labelId] })).status).toBe(403);
    // The label filter finds it in the main list
    expect(titles(await library(fan, `&label=${labelId}`))).toEqual(["Soup"]);
    // Gone once it is not readable any more
    await setVisibility(owner, recipe, "private");
    expect((await call(fan, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [] })).status).toBe(404);
  });
  it("go when the saver unsaves the recipe, and the owner's own labels stay", async () => {
    const { admin, owner, fan } = await setup();
    const labelId = ((await jsonOf(await call(admin, "/labels"))).items?.[0] ?? (await jsonOf(await call(admin, "/labels")))[0]).id as string;
    const recipe = await createRecipe(owner, "Soup");
    await call(owner, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [labelId] });
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    await call(fan, `/recipes/${recipe.id}/labels`, "PUT", { labelIds: [labelId] });
    await call(fan, `/recipes/${recipe.id}/save`, "DELETE");
    // The owner unsaving their own recipe (a no-op) keeps their labels too
    await call(owner, `/recipes/${recipe.id}/save`, "DELETE");
    expect(test.ctx.db.select({ userId: userRecipeLabels.userId }).from(userRecipeLabels).all()).toEqual([{ userId: owner.id }]);
    await call(fan, `/recipes/${recipe.id}/save`, "PUT");
    expect((await jsonOf(await call(fan, `/recipes/${recipe.id}`))).labelIds).toEqual([]);
  });
});

describe("canLabel", () => {
  it("allows the owner and, with `saved`, the saver; visitors never", () => {
    const recipe = { ownerId: "a", visibility: "public" as const };
    expect(canLabel({ id: "b" }, recipe)).toBe(false);
    expect(canLabel({ id: "b" }, recipe, true)).toBe(true);
    expect(canLabel({ id: "a" }, recipe)).toBe(true);
    expect(canLabel(null, recipe, true)).toBe(false);
  });
});

describe("copying", () => {
  it("makes a private recipe of the viewer with the same content and a link to the original", async () => {
    const { owner, fan } = await setup();
    const original = await createRecipe(owner, "Soup", "public", { rating: 5, note: "Salty", description: "Good" });
    const response = await call(fan, `/recipes/${original.id}/copy`, "POST");
    expect(response.status).toBe(201);
    const copy = (await jsonOf(response)) as Recipe;
    expect(copy.id).not.toBe(original.id);
    expect(copy).toMatchObject({
      title: "Soup",
      description: "Good",
      note: "Salty",
      visibility: "private",
      rating: null,
      owner: { id: fan.id },
      ingredientCategories: original.ingredientCategories,
      stepCategories: original.stepCategories,
      saved: false,
      labelIds: [],
    });
    expect(copy.basedOn).toEqual({ recipeId: original.id, ownerId: owner.id, title: "Soup", ownerName: original.owner.displayName, ownerUsername: owner.username, available: true });
    // The copy belongs to the viewer: editable by them, not readable by others
    expect((await call(fan, `/recipes/${copy.id}`)).status).toBe(200);
    expect((await call(owner, `/recipes/${copy.id}`)).status).toBe(404);
    const mine = (await jsonOf(await call(fan, "/recipes?scope=mine"))) as Page<RecipeSummary>;
    expect(mine.items.map((item) => item.id)).toEqual([copy.id]);
    expect(mine.items[0].basedOn?.recipeId).toBe(original.id);
  });

  it("keeps the categories", async () => {
    const { admin, owner, fan } = await setup();
    const categories = await jsonOf(await call(admin, "/categories"));
    const categoryId = (categories.items ?? categories)[0].id as string;
    const original = await createRecipe(owner, "Soup", "public", { categoryIds: [categoryId] });
    const copy = (await jsonOf(await call(fan, `/recipes/${original.id}/copy`, "POST"))) as Recipe;
    expect(copy.categoryIds).toEqual([categoryId]);
  });

  it("leaves no copy, category link or image behind when copying the images fails", async () => {
    const { admin, owner, fan } = await setup();
    const categories = await jsonOf(await call(admin, "/categories"));
    const original = await createRecipe(owner, "Soup", "public", { categoryIds: [(categories.items ?? categories)[0].id] });
    await upload(owner, `/recipes/${original.id}/cover`, await photoWithGps(400, 300));
    const realCopy = test.ctx.images.copyRecipeImages.bind(test.ctx.images);
    // Some files arrive before it fails
    const failing = spyOn(test.ctx.images, "copyRecipeImages").mockImplementation(async (from, to) => {
      await realCopy(from, to);
      throw new Error("disk full");
    });
    const response = await call(fan, `/recipes/${original.id}/copy`, "POST");
    failing.mockRestore();
    expect(response.status).toBe(500);
    expect(test.ctx.db.select().from(recipes).all().map((row) => row.id)).toEqual([original.id]);
    expect(test.ctx.db.$client.query("SELECT recipe_id FROM recipe_categories").all()).toEqual([{ recipe_id: original.id }]);
    expect(new Set(test.ctx.db.select().from(images).all().map((row) => row.ownerId))).toEqual(new Set([original.id]));
    const folders = readdirSync(join(test.dataDir, "images", "recipes"));
    expect(folders).toEqual([original.id]);
    expect(((await jsonOf(await call(fan, "/recipes?scope=mine"))) as Page<RecipeSummary>).items).toEqual([]);
  });

  it("copies the images into the new recipe, which outlive the original", async () => {
    const { owner, fan } = await setup();
    const original = await createRecipe(owner, "Soup");
    await upload(owner, `/recipes/${original.id}/cover`, await photoWithGps(400, 300));
    await upload(owner, `/recipes/${original.id}/steps/s1/picture`, await photoWithGps(300, 300));
    const copy = (await jsonOf(await call(fan, `/recipes/${original.id}/copy`, "POST"))) as Recipe;
    expect(copy).toMatchObject({ hasCover: true, stepPictureIds: ["s1"] });
    const folder = (id: string) => join(test.dataDir, "images", "recipes", id);
    for (const file of ["cover.webp", "cover-thumb.webp", "steps/s1.webp"]) {
      expect(existsSync(join(folder(copy.id), file))).toBe(true);
    }
    const rows = test.ctx.db.select().from(images).where(eq(images.ownerId, copy.id)).all();
    expect(rows.map((row) => row.kind).sort()).toEqual(["cover", "cover-thumb", "step"]);

    await call(owner, `/recipes/${original.id}`, "DELETE");
    expect(existsSync(folder(original.id))).toBe(false);
    for (const file of ["cover.webp", "cover-thumb.webp", "steps/s1.webp"]) {
      expect(existsSync(join(folder(copy.id), file))).toBe(true);
    }
    const cover = await call(fan, `/images/recipes/${copy.id}/cover`);
    expect(cover.status).toBe(200);
    expect(cover.headers.get("content-type")).toBe("image/webp");
    expect((await call(owner, `/images/recipes/${copy.id}/cover`)).status).toBe(404);
  });

  it("can be made of own recipes of any visibility, but not of others' non-public ones", async () => {
    const { owner, fan } = await setup();
    const priv = await createRecipe(owner, "Private", "private");
    const own = await call(owner, `/recipes/${priv.id}/copy`, "POST");
    expect(own.status).toBe(201);
    // Nothing to point at: the private title would show once the copy is made public
    expect(((await jsonOf(own)) as Recipe).basedOn).toBeNull();
    expect((await call(fan, `/recipes/${priv.id}/copy`, "POST")).status).toBe(404);
    expect((await call(fan, "/recipes/nope/copy", "POST")).status).toBe(404);
  });

  it("works for a household recipe of a member, and for nobody outside the household", async () => {
    const { owner, fan, other } = await setup();
    await call(owner, "/household", "POST", { name: "Home" });
    const invite = (await jsonOf(await call(owner, "/household/invites", "POST", { userId: fan.id }))).invite;
    await call(fan, `/household/invites/${invite.id}/accept`, "POST", { confirm: true });
    const household = await createRecipe(owner, "Household", "household");
    const response = await call(fan, `/recipes/${household.id}/copy`, "POST");
    expect(response.status).toBe(201);
    const copy = (await jsonOf(response)) as Recipe;
    expect(copy).toMatchObject({ title: "Household", visibility: "private", owner: { id: fan.id }, basedOn: { recipeId: household.id, ownerId: owner.id } });
    expect((await call(owner, `/recipes/${copy.id}`)).status).toBe(404);
    // Not in the household: the recipe does not exist for them
    expect((await call(other, `/recipes/${household.id}/copy`, "POST")).status).toBe(404);
    // Saving stays for public recipes
    expect((await call(fan, `/recipes/${household.id}/save`, "PUT")).status).toBe(400);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const recipe = await createRecipe(owner, "Soup");
    expect((await call(undefined, `/recipes/${recipe.id}/copy`, "POST")).status).toBe(401);
    expect((await call(banned, `/recipes/${recipe.id}/copy`, "POST")).status).toBe(403);
  });

  it("tells the copier's devices", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(owner, "Soup");
    const { events, unsubscribe } = listen(userTopic(fan.id));
    const copy = (await jsonOf(await call(fan, `/recipes/${recipe.id}/copy`, "POST"))) as Recipe;
    expect(events.map((event) => event.payload)).toEqual([{ resource: "recipe", id: copy.id }]);
    unsubscribe();
  });

  it("shows whether the original is still available, and its last title and owner when it is not", async () => {
    const { owner, fan, other } = await setup();
    const original = await createRecipe(owner, "Soup");
    const copy = (await jsonOf(await call(fan, `/recipes/${original.id}/copy`, "POST"))) as Recipe;
    const basedOn = async () => (await jsonOf(await call(fan, `/recipes/${copy.id}`))).basedOn;

    // Live while readable
    const { id: _id, owner: _o, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = original;
    await call(owner, `/recipes/${original.id}`, "PUT", { ...input, title: "Soup v2" });
    expect(await basedOn()).toMatchObject({ title: "Soup v2", available: true });

    await setVisibility(owner, original, "private");
    // The owner's account still exists, so the name still links to their profile, under the username they have now
    test.ctx.db.update(userTable).set({ username: "soup-maker" }).where(eq(userTable.id, owner.id)).run();
    expect(await basedOn()).toMatchObject({ recipeId: original.id, title: "Soup", ownerUsername: "soup-maker", available: false });
    // Still the copy of its original for the original's owner
    expect((await jsonOf(await call(other, `/recipes/${original.id}`, "GET"))).error).toBe("not_found");

    await call(owner, `/recipes/${original.id}`, "DELETE");
    expect(await basedOn()).toMatchObject({ available: false, ownerId: owner.id });
    expect((await call(fan, `/recipes/${copy.id}`)).status).toBe(200);
  });

  it("shows deleted user once the original's owner is gone", async () => {
    const { owner, fan } = await setup();
    const original = await createRecipe(owner, "Soup");
    const copy = (await jsonOf(await call(fan, `/recipes/${original.id}/copy`, "POST"))) as Recipe;
    await setVisibility(owner, original, "private");
    await deleteAccount(test.ctx, owner.id);
    const body = (await jsonOf(await call(fan, `/recipes/${copy.id}`))) as Recipe;
    expect(body.basedOn).toMatchObject({ ownerName: "Deleted user", ownerId: "deleted-user", ownerUsername: null, available: false });
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).all()).toEqual([]);
  });

  it("is independent: edits of the copy leave the original alone, and a copy of your own copy keeps its origin", async () => {
    const { owner, fan } = await setup();
    const original = await createRecipe(owner, "Soup");
    const copy = (await jsonOf(await call(fan, `/recipes/${original.id}/copy`, "POST"))) as Recipe;
    const { id: _id, owner: _o, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = copy;
    await call(fan, `/recipes/${copy.id}`, "PUT", { ...input, title: "My soup" });
    expect((await jsonOf(await call(owner, `/recipes/${original.id}`))).title).toBe("Soup");
    const second = (await jsonOf(await call(fan, `/recipes/${copy.id}/copy`, "POST"))) as Recipe;
    expect(second.basedOn).toMatchObject({ recipeId: original.id, ownerId: owner.id, title: "Soup" });
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, original.id)).get()?.basedOnRecipeId).toBeNull();
  });
});

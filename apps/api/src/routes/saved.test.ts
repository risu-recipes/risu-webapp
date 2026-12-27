import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeStub, RecipeSummary, SavedRecipe } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { images, publicRequests, recipes, savedRecipes, userRecipeLabels, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { canLabel } from "../lib/recipes/permissions";
import { call, createPublicRecipe, createRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
import { photoWithGps, uploadPicture } from "../test/images";
import { listen } from "../test/liveHelpers";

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
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const fan = await createTestUser(test.ctx);
  const other = await createTestUser(test.ctx);
  return { admin, owner, fan, other };
}

const library = async (user: TestUser, query = "") => (await jsonOf(await call(app, user, `/recipes?scope=all${query}`))) as Page<RecipeSummary | RecipeStub>;
const titles = (page: Page<RecipeSummary | RecipeStub>) => page.items.map((item) => item.title);

describe("saving", () => {
  it("works for someone else's public recipe and shows up in the recipe", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await jsonOf(await call(app, fan, `/recipes/${recipe.id}`))).saved).toBe(false);
    const response = await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).saved).toBe(true);
    expect((await jsonOf(await call(app, fan, `/recipes/${recipe.id}`))).saved).toBe(true);
    // Saving again changes nothing
    expect((await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" })).status).toBe(200);
    expect(test.ctx.db.select().from(savedRecipes).all()).toHaveLength(1);
    // Only the saver sees the flag
    expect((await jsonOf(await call(app, owner, `/recipes/${recipe.id}`))).saved).toBe(false);
  });

  it("is refused for own, private and household recipes", async () => {
    const { owner, fan } = await setup();
    const own = await createPublicRecipe(app, owner, "Own");
    const priv = await createRecipe(app, owner, { title: "Private", visibility: "private" });
    const household = await createRecipe(app, owner, { title: "Household", visibility: "household" });
    expect((await call(app, owner, `/recipes/${own.id}/save`, { method: "PUT" })).status).toBe(400);
    expect((await call(app, fan, `/recipes/${priv.id}/save`, { method: "PUT" })).status).toBe(404);
    expect((await call(app, fan, `/recipes/${household.id}/save`, { method: "PUT" })).status).toBe(404);
    expect((await call(app, fan, "/recipes/nope/save", { method: "PUT" })).status).toBe(404);
  });

  it("is refused for a household recipe of a member, who can read it", async () => {
    const { owner, fan } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const household = await createRecipe(app, owner, { title: "Household", visibility: "household" });
    expect((await call(app, fan, `/recipes/${household.id}`)).status).toBe(200);
    expect((await call(app, fan, `/recipes/${household.id}/save`, { method: "PUT" })).status).toBe(400);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await call(app, undefined, `/recipes/${recipe.id}/save`, { method: "PUT" })).status).toBe(401);
    expect((await call(app, undefined, `/recipes/${recipe.id}/save`, { method: "DELETE" })).status).toBe(401);
    expect((await call(app, undefined, "/saved")).status).toBe(401);
    expect((await call(app, banned, `/recipes/${recipe.id}/save`, { method: "PUT" })).status).toBe(403);
    expect((await call(app, banned, "/saved")).status).toBe(403);
  });

  it("can be undone, also twice", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    expect((await call(app, fan, `/recipes/${recipe.id}/save`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, fan, `/recipes/${recipe.id}/save`, { method: "DELETE" })).status).toBe(204);
    expect((await jsonOf(await call(app, fan, "/saved"))).items).toEqual([]);
    expect(titles(await library(fan))).toEqual([]);
  });

  it("tells the saver's devices", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const events = listen(test.ctx, [userTopic(fan.id)]);
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "DELETE" });
    expect(events.map((event) => event.payload)).toEqual([{ resource: "recipe", id: recipe.id }, { resource: "recipe", id: recipe.id }]);
  });

  it("tells savers when the owner changes or deletes the recipe while it is or was public", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    const events = listen(test.ctx, [userTopic(fan.id)]);
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    expect(events).toHaveLength(1);
    // Edits, pictures and the delete of a recipe the saver cannot read stay quiet
    await updateRecipe(app, owner, recipe, { visibility: "household" });
    expect((await uploadPicture(app, owner, `/recipes/${recipe.id}/cover`, await photoWithGps(400, 300))).status).toBe(200);
    await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" });
    expect(events).toHaveLength(1);
  });

  it("tells savers when a recipe turns public again and when a public one is deleted", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    const events = listen(test.ctx, [userTopic(fan.id)]);
    await updateRecipe(app, owner, recipe, { visibility: "public" });
    await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" });
    expect(events).toHaveLength(2);
  });
});

describe("the main list", () => {
  it("holds own and saved recipes, filterable by source", async () => {
    const { owner, fan } = await setup();
    const theirs = await createPublicRecipe(app, owner, "Theirs");
    await createPublicRecipe(app, fan, "Mine");
    await createPublicRecipe(app, owner, "Not saved");
    await call(app, fan, `/recipes/${theirs.id}/save`, { method: "PUT" });
    const all = await library(fan, "&sort=title");
    expect(titles(all)).toEqual(["Mine", "Theirs"]);
    expect(all.total).toBe(2);
    const saved = all.items.find((item) => item.title === "Theirs") as RecipeSummary;
    expect(saved.owner.id).toBe(owner.id);
    expect(titles(await library(fan, "&source=own"))).toEqual(["Mine"]);
    expect(titles(await library(fan, "&source=saved"))).toEqual(["Theirs"]);
    // The plain "mine" list stays as it was
    const mine = (await jsonOf(await call(app, fan, "/recipes?scope=mine"))) as Page<RecipeSummary>;
    expect(mine.items.map((item) => item.title)).toEqual(["Mine"]);
  });

  it("needs an account", async () => {
    expect((await call(app, undefined, "/recipes?scope=all")).status).toBe(401);
  });

  it("shows stubs for recipes that were deleted or made private, after the real ones", async () => {
    const { owner, fan } = await setup();
    const kept = await createPublicRecipe(app, owner, "Kept");
    const hidden = await createPublicRecipe(app, owner, "Hidden");
    const deleted = await createPublicRecipe(app, owner, "Deleted");
    for (const recipe of [kept, hidden, deleted]) {
      await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    }
    await createPublicRecipe(app, fan, "Zucchini");
    await updateRecipe(app, owner, hidden, { visibility: "private" });
    await call(app, owner, `/recipes/${deleted.id}`, { method: "DELETE" });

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
    // No stubs for own recipes only or with a filter
    expect(titles(await library(fan, "&source=own"))).toEqual(["Zucchini"]);
    expect(titles(await library(fan, "&label=nope"))).toEqual([]);
    expect(await library(fan, "&difficulty=easy")).toMatchObject({ items: [], total: 0 });
    expect(await library(fan, "&totalTimeUnder=1800")).toMatchObject({ items: [], total: 0 });
    expect(titles(await library(fan, "&source=saved"))).toEqual(["Kept", "Deleted", "Hidden"]);
  });

  it("brings an entry back when the owner makes the recipe public again", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    expect(((await library(fan)).items[0] as RecipeStub).available).toBe(false);
    await updateRecipe(app, owner, recipe, { visibility: "public" });
    expect((await library(fan)).items[0]).toMatchObject({ id: recipe.id, title: "Soup" });
    expect((await library(fan)).items[0]).not.toHaveProperty("available");
  });

  it("keeps the last public title when a rename makes the recipe private in the same save", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, recipe, { title: "Better soup", visibility: "private" });
    expect(titles(await library(fan))).toEqual(["Soup"]);
  });

  it("does not learn a title the owner gives the recipe while it is private", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    await updateRecipe(app, owner, recipe, { title: "Secret soup", visibility: "private" });
    expect(titles(await library(fan))).toEqual(["Soup"]);
    expect(test.ctx.db.select({ title: savedRecipes.title }).from(savedRecipes).all()).toEqual([{ title: "Soup" }]);
  });

  it("stays after the owner's account is deleted, shown as deleted user", async () => {
    const { owner, fan } = await setup();
    const hidden = await createPublicRecipe(app, owner, "Hidden");
    const open = await createPublicRecipe(app, owner, "Open");
    await call(app, fan, `/recipes/${hidden.id}/save`, { method: "PUT" });
    await call(app, fan, `/recipes/${open.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, hidden, { visibility: "private" });
    await deleteAccount(test.ctx, owner.id);
    const all = await library(fan, "&sort=title");
    expect(all.items.map((item) => [item.title, item.owner.displayName])).toEqual([["Open", "Deleted user"], ["Hidden", "Deleted user"]]);
    const items = (await jsonOf(await call(app, fan, "/saved"))).items as SavedRecipe[];
    expect(items.map((item) => item.available)).toEqual([true, false]);
    // The private recipe went with the account
    expect(items.map((item) => item.deletedAt === null)).toEqual([true, false]);
  });

  it("loses the user's entries with their account", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await deleteAccount(test.ctx, fan.id);
    expect(test.ctx.db.select().from(savedRecipes).all()).toEqual([]);
  });
});

describe("GET /api/v1/saved", () => {
  it("lists entries with availability and the last request", async () => {
    const { owner, fan } = await setup();
    const a = await createPublicRecipe(app, owner, "A");
    const b = await createPublicRecipe(app, owner, "B");
    await call(app, fan, `/recipes/${a.id}/save`, { method: "PUT" });
    await call(app, fan, `/recipes/${b.id}/save`, { method: "PUT" });
    await updateRecipe(app, owner, b, { visibility: "private" });
    await call(app, fan, `/saved/${b.id}/request-public`, { method: "POST" });
    const items = (await jsonOf(await call(app, fan, "/saved"))).items as SavedRecipe[];
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.recipeId === a.id)).toMatchObject({ title: "A", available: true, requestedAt: null, deletedAt: null, owner: { id: owner.id } });
    expect(items.find((item) => item.recipeId === b.id)).toMatchObject({ title: "B", available: false, requestedAt: expect.any(String), deletedAt: null });
  });

  it("shows a recipe of a banned owner as not available", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "A");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, owner.id)).run();
    const items = (await jsonOf(await call(app, fan, "/saved"))).items as SavedRecipe[];
    expect(items).toEqual([expect.objectContaining({ recipeId: recipe.id, available: false, owner: expect.objectContaining({ id: owner.id }) })]);
  });

  it("says whether asking the owner to make it public can change anything", async () => {
    const { owner, fan } = await setup();
    const open = await createPublicRecipe(app, owner, "Open");
    const hidden = await createPublicRecipe(app, owner, "Hidden");
    const gone = await createPublicRecipe(app, owner, "Gone");
    for (const recipe of [open, hidden, gone]) {
      await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    }
    await updateRecipe(app, owner, hidden, { visibility: "private" });
    await call(app, owner, `/recipes/${gone.id}`, { method: "DELETE" });
    const askable = async () => Object.fromEntries(((await jsonOf(await call(app, fan, "/saved"))).items as SavedRecipe[]).map((item) => [item.title, item.askable]));
    expect(await askable()).toEqual({ Open: false, Hidden: true, Gone: false });
    // Public again but hidden while the owner is suspended: a request would ask for what is already done
    await updateRecipe(app, owner, hidden, { visibility: "public" });
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    expect(await askable()).toMatchObject({ Hidden: false });
  });

  it("takes as many queries for many entries as for one", async () => {
    const { owner, fan } = await setup();
    const queriesFor = async () => {
      const prepare = spyOn(test.ctx.db.$client, "prepare");
      expect((await call(app, fan, "/saved")).status).toBe(200);
      const total = prepare.mock.calls.length;
      prepare.mockRestore();
      return total;
    };
    await call(app, fan, `/recipes/${(await createPublicRecipe(app, owner, "A")).id}/save`, { method: "PUT" });
    const one = await queriesFor();
    for (const title of ["B", "C", "D"]) {
      await call(app, fan, `/recipes/${(await createPublicRecipe(app, owner, title)).id}/save`, { method: "PUT" });
    }
    expect(await queriesFor()).toBe(one);
  });

  it("says when the owner deleted the recipe, for every saver", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await call(app, other, `/recipes/${recipe.id}/save`, { method: "PUT" });
    const before = Date.now();
    await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" });
    for (const saver of [fan, other]) {
      const [item] = (await jsonOf(await call(app, saver, "/saved"))).items as SavedRecipe[];
      expect(item).toMatchObject({ recipeId: recipe.id, available: false });
      expect(new Date(item!.deletedAt!).getTime()).toBeGreaterThanOrEqual(before - 1000);
    }
  });
});

describe("request to make a recipe public again", () => {
  async function unavailable() {
    const users = await setup();
    const recipe = await createPublicRecipe(app, users.owner, "Soup");
    await call(app, users.fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await updateRecipe(app, users.owner, recipe, { visibility: "private" });
    return { ...users, recipe };
  }

  it("is recorded for the owner", async () => {
    const { owner, fan, recipe } = await unavailable();
    const response = await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" });
    expect(response.status).toBe(201);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([expect.objectContaining({ userId: fan.id, recipeId: recipe.id, ownerId: owner.id })]);
  });

  it("is allowed once a week per recipe", async () => {
    const { fan, recipe } = await unavailable();
    await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" });
    const again = await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" });
    expect(again.status).toBe(429);
    expect((await jsonOf(again)).error).toBe("rate_limited");
    expect(Number(again.headers.get("retry-after"))).toBeGreaterThan(6 * 24 * 60 * 60);
    test.ctx.db.update(publicRequests).set({ requestedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).run();
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(201);
  });

  it("needs a saved entry that is no longer available", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(404);
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(409);
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    expect((await call(app, other, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(404);
    expect((await call(app, undefined, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(401);
  });

  it("is refused for a public recipe that is only hidden because its owner is suspended, and tells nobody", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(409);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([]);
  });

  it("is 404 for a recipe the owner deleted", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" });
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(404);
    expect(test.ctx.db.select().from(publicRequests).all()).toEqual([]);
  });
});

describe("labels on saved recipes", () => {
  it("can be set by the saver, who alone sees them", async () => {
    const { admin, owner, fan, other } = await setup();
    const label = (await jsonOf(await call(app, admin, "/labels"))).items?.[0] ?? (await jsonOf(await call(app, admin, "/labels")))[0];
    const labelId = (label as { id: string }).id;
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const before = await call(app, fan, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [labelId] } });
    expect(before.status).toBe(403);
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    const labelled = await call(app, fan, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [labelId] } });
    expect(labelled.status).toBe(200);
    expect((await jsonOf(labelled)).labelIds).toEqual([labelId]);
    expect((await jsonOf(await call(app, owner, `/recipes/${recipe.id}`))).labelIds).toEqual([]);
    expect((await call(app, other, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [labelId] } })).status).toBe(403);
    // The label filter finds it in the main list
    expect(titles(await library(fan, `&label=${labelId}`))).toEqual(["Soup"]);
    // Gone once it is not readable any more
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    expect((await call(app, fan, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [] } })).status).toBe(404);
  });
  it("go when the saver unsaves the recipe, and the owner's own labels stay", async () => {
    const { admin, owner, fan } = await setup();
    const labelId = ((await jsonOf(await call(app, admin, "/labels"))).items?.[0] ?? (await jsonOf(await call(app, admin, "/labels")))[0]).id as string;
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, owner, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [labelId] } });
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    await call(app, fan, `/recipes/${recipe.id}/labels`, { method: "PUT", body: { labelIds: [labelId] } });
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "DELETE" });
    // The owner unsaving their own recipe (a no-op) keeps their labels too
    await call(app, owner, `/recipes/${recipe.id}/save`, { method: "DELETE" });
    expect(test.ctx.db.select({ userId: userRecipeLabels.userId }).from(userRecipeLabels).all()).toEqual([{ userId: owner.id }]);
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    expect((await jsonOf(await call(app, fan, `/recipes/${recipe.id}`))).labelIds).toEqual([]);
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
    const original = await createPublicRecipe(app, owner, "Soup", { rating: 5, note: "Salty", description: "Good" });
    const response = await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" });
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
    expect(copy.basedOn).toEqual({ recipeId: original.id, ownerId: owner.id, title: "Soup", ownerName: original.owner.displayName, ownerUsername: owner.username, available: true, serverKey: null });
    // The copy belongs to the viewer: editable by them, not readable by others
    expect((await call(app, fan, `/recipes/${copy.id}`)).status).toBe(200);
    expect((await call(app, owner, `/recipes/${copy.id}`)).status).toBe(404);
    const mine = (await jsonOf(await call(app, fan, "/recipes?scope=mine"))) as Page<RecipeSummary>;
    expect(mine.items.map((item) => item.id)).toEqual([copy.id]);
    expect(mine.items[0].basedOn?.recipeId).toBe(original.id);
  });

  it("keeps the categories", async () => {
    const { admin, owner, fan } = await setup();
    const categories = await jsonOf(await call(app, admin, "/categories"));
    const categoryId = (categories.items ?? categories)[0].id as string;
    const original = await createPublicRecipe(app, owner, "Soup", { categoryIds: [categoryId] });
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    expect(copy.categoryIds).toEqual([categoryId]);
  });

  it("leaves no copy, category link or image behind when copying the images fails", async () => {
    const { admin, owner, fan } = await setup();
    const categories = await jsonOf(await call(app, admin, "/categories"));
    const original = await createPublicRecipe(app, owner, "Soup", { categoryIds: [(categories.items ?? categories)[0].id] });
    expect((await uploadPicture(app, owner, `/recipes/${original.id}/cover`, await photoWithGps(400, 300))).status).toBe(200);
    const realCopy = test.ctx.images.copyRecipeImages.bind(test.ctx.images);
    // Some files arrive before it fails
    const failing = spyOn(test.ctx.images, "copyRecipeImages").mockImplementation(async (from, to) => {
      await realCopy(from, to);
      throw new Error("disk full");
    });
    const response = await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" });
    failing.mockRestore();
    expect(response.status).toBe(500);
    expect(test.ctx.db.select().from(recipes).all().map((row) => row.id)).toEqual([original.id]);
    expect(test.ctx.db.$client.query("SELECT recipe_id FROM recipe_categories").all()).toEqual([{ recipe_id: original.id }]);
    expect(new Set(test.ctx.db.select().from(images).all().map((row) => row.ownerId))).toEqual(new Set([original.id]));
    const folders = readdirSync(join(test.dataDir, "images", "recipes"));
    expect(folders).toEqual([original.id]);
    expect(((await jsonOf(await call(app, fan, "/recipes?scope=mine"))) as Page<RecipeSummary>).items).toEqual([]);
  });

  it("copies the images into the new recipe, which outlive the original", async () => {
    const { owner, fan } = await setup();
    const original = await createPublicRecipe(app, owner, "Soup");
    expect((await uploadPicture(app, owner, `/recipes/${original.id}/cover`, await photoWithGps(400, 300))).status).toBe(200);
    expect((await uploadPicture(app, owner, `/recipes/${original.id}/steps/s1/picture`, await photoWithGps(300, 300))).status).toBe(200);
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    expect(copy).toMatchObject({ hasCover: true, stepPictureIds: ["s1"] });
    const folder = (id: string) => join(test.dataDir, "images", "recipes", id);
    for (const file of ["cover.webp", "cover-thumb.webp", "steps/s1.webp"]) {
      expect(existsSync(join(folder(copy.id), file))).toBe(true);
    }
    const rows = test.ctx.db.select().from(images).where(eq(images.ownerId, copy.id)).all();
    expect(rows.map((row) => row.kind).sort()).toEqual(["cover", "cover-thumb", "step"]);

    await call(app, owner, `/recipes/${original.id}`, { method: "DELETE" });
    expect(existsSync(folder(original.id))).toBe(false);
    for (const file of ["cover.webp", "cover-thumb.webp", "steps/s1.webp"]) {
      expect(existsSync(join(folder(copy.id), file))).toBe(true);
    }
    const cover = await call(app, fan, `/images/recipes/${copy.id}/cover`);
    expect(cover.status).toBe(200);
    expect(cover.headers.get("content-type")).toBe("image/webp");
    expect((await call(app, owner, `/images/recipes/${copy.id}/cover`)).status).toBe(404);
  });

  it("can be made of own recipes of any visibility, but not of others' non-public ones", async () => {
    const { owner, fan } = await setup();
    const priv = await createRecipe(app, owner, { title: "Private", visibility: "private" });
    const own = await call(app, owner, `/recipes/${priv.id}/copy`, { method: "POST" });
    expect(own.status).toBe(201);
    // Nothing to point at: the private title would show once the copy is made public
    expect(((await jsonOf(own)) as Recipe).basedOn).toBeNull();
    expect((await call(app, fan, `/recipes/${priv.id}/copy`, { method: "POST" })).status).toBe(404);
    expect((await call(app, fan, "/recipes/nope/copy", { method: "POST" })).status).toBe(404);
  });

  it("works for a household recipe of a member, and for nobody outside the household", async () => {
    const { owner, fan, other } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const household = await createRecipe(app, owner, { title: "Household", visibility: "household" });
    const response = await call(app, fan, `/recipes/${household.id}/copy`, { method: "POST" });
    expect(response.status).toBe(201);
    const copy = (await jsonOf(response)) as Recipe;
    expect(copy).toMatchObject({ title: "Household", visibility: "private", owner: { id: fan.id }, basedOn: { recipeId: household.id, ownerId: owner.id } });
    expect((await call(app, owner, `/recipes/${copy.id}`)).status).toBe(404);
    // Not in the household: the recipe does not exist for them
    expect((await call(app, other, `/recipes/${household.id}/copy`, { method: "POST" })).status).toBe(404);
    // Saving stays for public recipes
    expect((await call(app, fan, `/recipes/${household.id}/save`, { method: "PUT" })).status).toBe(400);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await call(app, undefined, `/recipes/${recipe.id}/copy`, { method: "POST" })).status).toBe(401);
    expect((await call(app, banned, `/recipes/${recipe.id}/copy`, { method: "POST" })).status).toBe(403);
  });

  it("tells the copier's devices", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const events = listen(test.ctx, [userTopic(fan.id)]);
    const copy = (await jsonOf(await call(app, fan, `/recipes/${recipe.id}/copy`, { method: "POST" }))) as Recipe;
    expect(events.map((event) => event.payload)).toEqual([{ resource: "recipe", id: copy.id }]);
  });

  it("shows whether the original is still available, and its last title and owner when it is not", async () => {
    const { owner, fan, other } = await setup();
    const original = await createPublicRecipe(app, owner, "Soup");
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    const basedOn = async () => (await jsonOf(await call(app, fan, `/recipes/${copy.id}`))).basedOn;

    // Live while readable
    await updateRecipe(app, owner, original, { title: "Soup v2" });
    expect(await basedOn()).toMatchObject({ title: "Soup v2", available: true });

    await updateRecipe(app, owner, original, { visibility: "private" });
    // The owner's account still exists, so the name still links to their profile, under the username they have now
    test.ctx.db.update(userTable).set({ username: "soup-maker" }).where(eq(userTable.id, owner.id)).run();
    expect(await basedOn()).toMatchObject({ recipeId: original.id, title: "Soup", ownerUsername: "soup-maker", available: false });
    // Still the copy of its original for the original's owner
    expect((await jsonOf(await call(app, other, `/recipes/${original.id}`))).error).toBe("not_found");

    await call(app, owner, `/recipes/${original.id}`, { method: "DELETE" });
    expect(await basedOn()).toMatchObject({ available: false, ownerId: owner.id });
    expect((await call(app, fan, `/recipes/${copy.id}`)).status).toBe(200);
  });

  it("shows deleted user once the original's owner is gone", async () => {
    const { owner, fan } = await setup();
    const original = await createPublicRecipe(app, owner, "Soup");
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    await updateRecipe(app, owner, original, { visibility: "private" });
    await deleteAccount(test.ctx, owner.id);
    const body = (await jsonOf(await call(app, fan, `/recipes/${copy.id}`))) as Recipe;
    expect(body.basedOn).toMatchObject({ ownerName: "Deleted user", ownerId: "deleted-user", ownerUsername: null, available: false });
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).all()).toEqual([]);
  });

  it("is found again on the original by the one who made it, and by nobody else", async () => {
    const { owner, fan } = await setup();
    const original = await createPublicRecipe(app, owner, "Soup");
    const myCopyId = async (user?: TestUser) => ((await jsonOf(await call(app, user, `/recipes/${original.id}`))) as Recipe).myCopyId;
    expect(await myCopyId(fan)).toBeNull();
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    expect(copy.myCopyId).toBeNull();
    expect(await myCopyId(fan)).toBe(copy.id);
    expect(await myCopyId(owner)).toBeNull();
    // It became their own, as when a member of the household deletes their account
    test.ctx.db.update(recipes).set({ ownerId: fan.id }).where(eq(recipes.id, original.id)).run();
    expect(await myCopyId(fan)).toBeNull();
  });

  it("is independent: edits of the copy leave the original alone, and a copy of your own copy keeps its origin", async () => {
    const { owner, fan } = await setup();
    const original = await createPublicRecipe(app, owner, "Soup");
    const copy = (await jsonOf(await call(app, fan, `/recipes/${original.id}/copy`, { method: "POST" }))) as Recipe;
    await updateRecipe(app, fan, copy, { title: "My soup" });
    expect((await jsonOf(await call(app, owner, `/recipes/${original.id}`))).title).toBe("Soup");
    const second = (await jsonOf(await call(app, fan, `/recipes/${copy.id}/copy`, { method: "POST" }))) as Recipe;
    expect(second.basedOn).toMatchObject({ recipeId: original.id, ownerId: owner.id, title: "Soup" });
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, original.id)).get()?.basedOnRecipeId).toBeNull();
  });
});

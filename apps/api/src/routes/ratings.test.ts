import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeSummary } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { recipeRatings, recipes, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { updateSettings } from "../lib/instance/settings";
import { call, createPublicRecipe, createRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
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

const rate = (user: TestUser | undefined, recipe: Recipe, stars: unknown) => call(app, user, `/recipes/${recipe.id}/rating`, { method: "PUT", body: { stars } });
const community = async (user: TestUser | undefined, recipe: Recipe) => (await jsonOf(await call(app, user, `/recipes/${recipe.id}`))).community;
const publicList = async (user: TestUser | undefined, query = "") => (await jsonOf(await call(app, user, `/recipes?scope=public${query}`))) as Page<RecipeSummary>;

describe("rating rules", () => {
  it("lets a user rate someone else's public recipe", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const response = await rate(fan, recipe, 4);
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).community).toEqual({ average: 4, count: 1, mine: 4 });
  });

  it("refuses your own recipe", async () => {
    const { owner } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await rate(owner, recipe, 5)).status).toBe(400);
  });

  it("answers 404 for a private recipe and for one that does not exist", async () => {
    const { owner, fan } = await setup();
    const recipe = await createRecipe(app, owner, { title: "Secret", visibility: "private" });
    expect((await rate(fan, recipe, 5)).status).toBe(404);
    expect((await call(app, fan, `/recipes/${recipe.id}/rating`, { method: "DELETE" })).status).toBe(404);
    expect((await call(app, fan, "/recipes/nope/rating", { method: "PUT", body: { stars: 5 } })).status).toBe(404);
  });

  it("refuses a household recipe of a member, who can read it", async () => {
    const { owner, fan, other } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const recipe = await createRecipe(app, owner, { title: "Household", visibility: "household" });
    expect((await call(app, fan, `/recipes/${recipe.id}`)).status).toBe(200);
    expect((await rate(fan, recipe, 5)).status).toBe(400);
    expect((await rate(other, recipe, 5)).status).toBe(404);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect((await rate(undefined, recipe, 5)).status).toBe(401);
    expect((await call(app, undefined, `/recipes/${recipe.id}/rating`, { method: "DELETE" })).status).toBe(401);
    expect((await rate(banned, recipe, 5)).status).toBe(403);
    expect((await call(app, banned, `/recipes/${recipe.id}/rating`, { method: "DELETE" })).status).toBe(403);
  });

  it("accepts whole stars from 1 to 5 only", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    for (const stars of [0, 6, 2.5, "3", null]) {
      expect((await rate(fan, recipe, stars)).status).toBe(400);
    }
    expect((await call(app, fan, `/recipes/${recipe.id}/rating`, { method: "PUT", body: {} })).status).toBe(400);
    expect((await rate(fan, recipe, 1)).status).toBe(200);
    expect((await rate(fan, recipe, 5)).status).toBe(200);
  });
});

describe("community rating", () => {
  it("replaces your rating and averages the others", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    expect(await community(fan, recipe)).toEqual({ average: null, count: 0, mine: null });
    await rate(fan, recipe, 5);
    await rate(other, recipe, 2);
    expect(await community(fan, recipe)).toEqual({ average: 3.5, count: 2, mine: 5 });
    await rate(fan, recipe, 1);
    expect(await community(fan, recipe)).toEqual({ average: 1.5, count: 2, mine: 1 });
    expect(test.ctx.db.select().from(recipeRatings).all()).toHaveLength(2);
  });

  it("rounds the average to two decimals", async () => {
    const { owner, fan, other, admin } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await rate(other, recipe, 5);
    await rate(admin, recipe, 4);
    expect((await community(fan, recipe)).average).toBe(4.67);
  });

  it("shows everyone the average and only the viewer their own stars", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 4);
    expect(await community(owner, recipe)).toEqual({ average: 4, count: 1, mine: null });
    expect(await community(other, recipe)).toEqual({ average: 4, count: 1, mine: null });
    updateSettings(test.ctx, { publicContent: true });
    expect(await community(undefined, recipe)).toEqual({ average: 4, count: 1, mine: null });
  });

  it("removes only your rating", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await rate(other, recipe, 3);
    const response = await call(app, fan, `/recipes/${recipe.id}/rating`, { method: "DELETE" });
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).community).toEqual({ average: 3, count: 1, mine: null });
    // Again, with nothing left to remove
    expect((await call(app, fan, `/recipes/${recipe.id}/rating`, { method: "DELETE" })).status).toBe(200);
    expect(await community(other, recipe)).toEqual({ average: 3, count: 1, mine: 3 });
  });

  it("keeps the owner's own rating separate", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup", { rating: 5 });
    await rate(fan, recipe, 2);
    const own = await jsonOf(await call(app, owner, `/recipes/${recipe.id}`));
    expect(own.rating).toBe(5);
    expect(own.community).toEqual({ average: 2, count: 1, mine: null });
    expect((await jsonOf(await call(app, fan, `/recipes/${recipe.id}`))).rating).toBeNull();
  });

  it("is on listings and the profile list", async () => {
    const { owner, fan, other } = await setup();
    const rated = await createPublicRecipe(app, owner, "Rated");
    await createPublicRecipe(app, owner, "Plain");
    await rate(fan, rated, 4);
    await rate(other, rated, 5);
    const byId = (page: Page<RecipeSummary>) => Object.fromEntries(page.items.map((item) => [item.title, item.community]));
    expect(byId(await publicList(fan))).toEqual({ Rated: { average: 4.5, count: 2, mine: 4 }, Plain: { average: null, count: 0, mine: null } });
    const mine = (await jsonOf(await call(app, owner, "/recipes?scope=mine"))) as Page<RecipeSummary>;
    expect(byId(mine).Rated).toEqual({ average: 4.5, count: 2, mine: null });
    const profile = (await jsonOf(await call(app, fan, `/users/${owner.id}/profile`))).recipes as Page<RecipeSummary>;
    expect(byId(profile).Rated).toEqual({ average: 4.5, count: 2, mine: 4 });
  });

  it("returns the ratings of 30 recipes in one listing", async () => {
    const { owner, fan } = await setup();
    for (let index = 0; index < 30; index++) {
      const recipe = await createPublicRecipe(app, owner, `Recipe ${index}`);
      await rate(fan, recipe, 3);
    }
    const page = await publicList(fan, "&pageSize=50");
    expect(page.items).toHaveLength(30);
    expect(page.items.every((item) => item.community?.count === 1 && item.community.mine === 3)).toBe(true);
  });
});

describe("sorting by rating", () => {
  it("orders by average, then count, then newest, with unrated last", async () => {
    const { owner, fan, other, admin } = await setup();
    await createPublicRecipe(app, owner, "Unrated old");
    const fiveOne = await createPublicRecipe(app, owner, "Five once");
    const fourTwo = await createPublicRecipe(app, owner, "Four twice");
    const fourOneOld = await createPublicRecipe(app, owner, "Four once old");
    const fourOneNew = await createPublicRecipe(app, owner, "Four once new");
    await createPublicRecipe(app, owner, "Unrated new");
    // Same average and count: the newer recipe wins
    test.ctx.db.update(recipes).set({ createdAt: new Date(Date.now() - 100_000) }).where(eq(recipes.id, fourOneOld.id)).run();
    await rate(fan, fiveOne, 5);
    await rate(fan, fourTwo, 4);
    await rate(other, fourTwo, 4);
    await rate(fan, fourOneOld, 4);
    await rate(fan, fourOneNew, 4);
    const titles = (await publicList(admin, "&sort=rating")).items.map((item) => item.title);
    expect(titles).toEqual(["Five once", "Four twice", "Four once new", "Four once old", "Unrated new", "Unrated old"]);
  });

  it("ignores the ratings of a recipe that is not public", async () => {
    const { owner, fan } = await setup();
    const hidden = await createPublicRecipe(app, owner, "Hidden");
    const rated = await createPublicRecipe(app, owner, "Rated");
    await createPublicRecipe(app, owner, "Unrated");
    await rate(fan, hidden, 5);
    await rate(fan, rated, 2);
    await updateRecipe(app, owner, hidden, { visibility: "private" });
    for (const order of [0, 1]) {
      // The private recipe is older or newer than the unrated one: either way it ranks as unrated
      test.ctx.db.update(recipes).set({ createdAt: new Date(Date.now() - (order === 0 ? 100_000 : -100_000)) }).where(eq(recipes.id, hidden.id)).run();
      const mine = (await jsonOf(await call(app, owner, "/recipes?scope=mine&sort=rating"))) as Page<RecipeSummary>;
      expect(mine.items.map((item) => item.title)).toEqual(order === 0 ? ["Rated", "Unrated", "Hidden"] : ["Rated", "Hidden", "Unrated"]);
    }
  });

  it("works across pages", async () => {
    const { owner, fan } = await setup();
    const a = await createPublicRecipe(app, owner, "A");
    const b = await createPublicRecipe(app, owner, "B");
    await rate(fan, a, 2);
    await rate(fan, b, 5);
    const first = await publicList(fan, "&sort=rating&pageSize=1");
    expect(first.items.map((item) => item.title)).toEqual(["B"]);
    expect((await publicList(fan, "&sort=rating&pageSize=1&page=2")).items.map((item) => item.title)).toEqual(["A"]);
  });
});

describe("visibility and deletion", () => {
  it("hides the ratings of a recipe that is not public and brings them back", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await updateRecipe(app, owner, recipe, { visibility: "private" });
    expect(await community(owner, recipe)).toEqual({ average: null, count: 0, mine: null });
    expect(test.ctx.db.select().from(recipeRatings).all()).toHaveLength(1);
    await updateRecipe(app, owner, recipe, { visibility: "public" });
    expect(await community(fan, recipe)).toEqual({ average: 5, count: 1, mine: 5 });
  });

  it("does not count them for the household either", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await updateRecipe(app, owner, recipe, { visibility: "household" });
    expect((await community(owner, recipe)).count).toBe(0);
  });

  it("goes with the recipe", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    expect((await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect(test.ctx.db.select().from(recipeRatings).all()).toEqual([]);
  });

  it("keeps counting the ratings of a user who is banned later", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await rate(other, recipe, 3);
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, fan.id)).run();
    expect(await community(other, recipe)).toEqual({ average: 4, count: 2, mine: 3 });
  });

  it("goes with the account and the averages follow", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await rate(fan, recipe, 5);
    await rate(other, recipe, 3);
    await deleteAccount(test.ctx, fan.id);
    expect(await community(other, recipe)).toEqual({ average: 3, count: 1, mine: 3 });
    await deleteAccount(test.ctx, other.id);
    expect(await community(owner, recipe)).toEqual({ average: null, count: 0, mine: null });
    expect(test.ctx.db.select().from(recipeRatings).all()).toEqual([]);
  });
});

describe("live updates", () => {
  it("tells the owner, savers and the rater's devices", async () => {
    const { owner, fan, other } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await call(app, other, `/recipes/${recipe.id}/save`, { method: "PUT" });
    const ownerEvents = listen(test.ctx, [userTopic(owner.id)]);
    const saverEvents = listen(test.ctx, [userTopic(other.id)]);
    const raterEvents = listen(test.ctx, [userTopic(fan.id)]);
    await rate(fan, recipe, 4);
    await call(app, fan, `/recipes/${recipe.id}/rating`, { method: "DELETE" });
    const payload = { resource: "recipe", id: recipe.id } as const;
    expect(ownerEvents.map((event) => event.payload)).toEqual([payload, payload]);
    expect(saverEvents.map((event) => event.payload)).toEqual([payload, payload]);
    expect(raterEvents.map((event) => event.payload)).toEqual([payload, payload]);
  });
});

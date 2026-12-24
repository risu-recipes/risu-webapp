import type { Collection } from "@risu/shared/collection";
import type { LiveEvent } from "@risu/shared/live";
import type { Recipe } from "@risu/shared/recipe";
import type { TestUser } from "../test/authHelpers";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { categories, labels, recipes, savedRecipes, webhookDeliveries, webhooks } from "../db/schema";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

/** Anna with two own recipes, one of Mia's she saved and one of Ben's from her household; `hidden` is Mia's private one */
async function setup() {
  await createTestUser(test.ctx);
  const [anna, ben, mia] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
  createHousehold(test.ctx, [anna, ben]);
  const soup = await createRecipe(app, anna, { title: "Soup", visibility: "public" });
  const bread = await createRecipe(app, anna, { title: "Bread" });
  const saved = await createRecipe(app, mia, { title: "Shakshuka", visibility: "public" });
  const shared = await createRecipe(app, ben, { title: "Stew", visibility: "household" });
  const hidden = await createRecipe(app, mia, { title: "Secret" });
  await call(app, anna, `/recipes/${saved.id}/save`, { method: "PUT" });
  return { anna, ben, mia, soup, bread, saved, shared, hidden };
}

const batch = (user: TestUser | undefined, action: string, body: unknown) => call(app, user, `/recipes/batch/${action}`, { body });
const reload = async (user: TestUser, recipe: { id: string }): Promise<Recipe> => jsonOf(await call(app, user, `/recipes/${recipe.id}`));

async function done(user: TestUser, action: string, body: unknown) {
  const response = await batch(user, action, body);
  expect(response.status).toBe(200);
  return jsonOf(response);
}

async function refused(user: TestUser, action: string, body: unknown, status: number, code: string) {
  const response = await batch(user, action, body);
  expect([response.status, (await jsonOf(response)).error]).toEqual([status, code]);
}

function listen(user: TestUser) {
  const events: LiveEvent["payload"][] = [];
  test.ctx.live.hub.subscribe([userTopic(user.id)], { onEvent: (event) => events.push(event.payload), onClose: () => {} });
  return events;
}

const newLabel = (text: string) => test.ctx.db.insert(labels).values({ text, color: "coral", icon: "star" }).returning().get().id;
const newCategory = (name: string) => test.ctx.db.insert(categories).values({ name, icon: "soup" }).returning().get().id;

/** The webhook events queued for the user since the call, as event and recipe ids */
function watchWebhooks(user: TestUser) {
  test.ctx.db.insert(webhooks).values({ userId: user.id, url: "https://hooks.example.com", events: ["recipe.updated", "recipe.deleted"], secret: "s" }).run();
  return () => test.ctx.db.select().from(webhookDeliveries).all().map((row) => [row.event, ...(JSON.parse(row.payload) as { data: { recipes: { id: string }[] } }).data.recipes.map((recipe) => recipe.id)]);
}

describe("recipes that are gone", () => {
  it("changes nothing and says so, whatever the action", async () => {
    const { anna, soup, hidden } = await setup();
    const [label, category] = [newLabel("Quick"), newCategory("Soups")];
    for (const missing of [hidden.id, "never-there"]) {
      const recipeIds = [soup.id, missing];
      await refused(anna, "read", { recipeIds }, 404, "recipes_gone");
      await refused(anna, "delete", { recipeIds }, 404, "recipes_gone");
      await refused(anna, "labels", { add: [{ id: label, recipeIds }] }, 404, "recipes_gone");
      await refused(anna, "categories", { add: [{ id: category, recipeIds }] }, 404, "recipes_gone");
      await refused(anna, "collections", { create: [{ name: "New", recipeIds }] }, 404, "recipes_gone");
      await refused(anna, "visibility", { changes: [{ visibility: "private", recipeIds }] }, 404, "recipes_gone");
    }
    expect(await reload(anna, soup)).toEqual(soup as unknown as Recipe);
    expect((await jsonOf(await call(app, anna, "/collections"))).items).toEqual([]);
  });

  it("needs an account, a recipe and every recipe only once", async () => {
    const { anna, soup } = await setup();
    expect((await batch(undefined, "delete", { recipeIds: [soup.id] })).status).toBe(401);
    expect((await batch(anna, "delete", { recipeIds: [] })).status).toBe(400);
    expect((await batch(anna, "delete", { recipeIds: [soup.id, soup.id] })).status).toBe(400);
    expect((await batch(anna, "labels", {})).status).toBe(400);
  });
});

describe("POST /recipes/batch/read", () => {
  it("gives own, saved and household recipes in full, in the order asked for", async () => {
    const { anna, soup, saved, shared } = await setup();
    const { items } = await done(anna, "read", { recipeIds: [saved.id, soup.id, shared.id] });
    expect(items).toEqual([await reload(anna, saved), await reload(anna, soup), await reload(anna, shared)]);
  });
});

describe("POST /recipes/batch/labels", () => {
  it("labels own, saved and household recipes and undoes exactly that", async () => {
    const { anna, soup, bread, saved, shared } = await setup();
    const [quick, winter] = [newLabel("Quick"), newLabel("Winter")];
    await call(app, anna, `/recipes/${soup.id}/labels`, { method: "PUT", body: { labelIds: [quick, winter] } });
    const events = listen(anna);
    const recipeIds = [soup.id, bread.id, saved.id, shared.id];
    const result = await done(anna, "labels", { add: [{ id: quick, recipeIds }], remove: [{ id: winter, recipeIds }] });

    expect(result).toEqual({ added: [{ id: quick, recipeIds: [bread.id, saved.id, shared.id] }], removed: [{ id: winter, recipeIds: [soup.id] }] });
    expect((await reload(anna, saved)).labelIds).toEqual([quick]);
    expect(events).toEqual([{ resource: "recipe" }]);

    await done(anna, "labels", { add: result.removed, remove: result.added });
    expect((await reload(anna, soup)).labelIds.sort()).toEqual([quick, winter].sort());
    expect((await reload(anna, bread)).labelIds).toEqual([]);
  });

  it("refuses a public recipe that is not saved, and unknown labels", async () => {
    const { anna, mia, soup } = await setup();
    const label = newLabel("Quick");
    const other = await createRecipe(app, mia, { title: "Pie", visibility: "public" });
    await refused(anna, "labels", { add: [{ id: label, recipeIds: [soup.id, other.id] }] }, 403, "forbidden");
    await refused(anna, "labels", { add: [{ id: "nope", recipeIds: [soup.id] }] }, 400, "validation_failed");
    expect((await reload(anna, soup)).labelIds).toEqual([]);
  });

  it("sends no event when nothing changed", async () => {
    const { anna, soup } = await setup();
    const events = listen(anna);
    expect(await done(anna, "labels", { remove: [{ id: newLabel("Quick"), recipeIds: [soup.id] }] })).toEqual({ added: [], removed: [] });
    expect(events).toEqual([]);
  });
});

describe("POST /recipes/batch/categories", () => {
  it("changes only the recipes that were different, and undoes exactly that", async () => {
    const { anna, soup, bread } = await setup();
    const category = newCategory("Feast");
    const pie = await createRecipe(app, anna, { title: "Pie", categoryIds: [category] });
    const events = listen(anna);
    const sent = watchWebhooks(anna);
    const result = await done(anna, "categories", { add: [{ id: category, recipeIds: [soup.id, bread.id, pie.id] }] });

    expect(result).toEqual({ added: [{ id: category, recipeIds: [soup.id, bread.id] }], removed: [] });
    expect((await reload(anna, soup)).categoryIds).toEqual([category]);
    expect((await reload(anna, soup)).updatedAt > soup.updatedAt).toBe(true);
    expect((await reload(anna, pie)).updatedAt).toBe(pie.updatedAt);
    expect(events).toEqual([{ resource: "recipe" }]);
    expect(sent()).toEqual([["recipe.updated", soup.id, bread.id]]);

    await done(anna, "categories", { remove: result.added });
    expect((await reload(anna, soup)).categoryIds).toEqual([]);
    expect((await reload(anna, pie)).categoryIds).toEqual([category]);
  });

  it("refuses all of it when one recipe belongs to someone else", async () => {
    const { anna, soup, saved, shared } = await setup();
    const category = newCategory("Feast");
    for (const other of [saved, shared]) {
      await refused(anna, "categories", { add: [{ id: category, recipeIds: [soup.id, other.id] }] }, 403, "forbidden");
    }
    expect((await reload(anna, soup)).categoryIds).toEqual([]);
  });

  it("puts no recipe into more categories than it can have", async () => {
    const { anna, soup, bread } = await setup();
    const many = Array.from({ length: 20 }, (_, index) => newCategory(`Category ${index}`));
    const full = await createRecipe(app, anna, { title: "Full", categoryIds: many });
    await refused(anna, "categories", { add: [{ id: newCategory("One more"), recipeIds: [soup.id, bread.id, full.id] }] }, 400, "validation_failed");
    expect((await reload(anna, soup)).categoryIds).toEqual([]);
  });
});

describe("POST /recipes/batch/collections", () => {
  const open = async (user: TestUser, id: string): Promise<Collection> => jsonOf(await call(app, user, `/collections/${id}`));
  const titles = async (user: TestUser, id: string) => (await open(user, id)).recipes.map((recipe) => recipe.title);
  const newCollection = async (user: TestUser, name: string, extra = {}) => (await jsonOf(await call(app, user, "/collections", { body: { name, ...extra } }))).id as string;

  it("adds to one, takes out of another and starts a new one, with one event for everybody concerned", async () => {
    const { anna, ben, soup, bread, saved } = await setup();
    const [weekend, party] = [await newCollection(anna, "Weekend", { visibility: "household" }), await newCollection(anna, "Party")];
    await done(anna, "collections", { add: [{ id: weekend, recipeIds: [bread.id] }, { id: party, recipeIds: [saved.id, soup.id, bread.id] }] });
    const [mine, theirs] = [listen(anna), listen(ben)];

    const result = await done(anna, "collections", {
      create: [{ name: "New", recipeIds: [soup.id, saved.id] }],
      add: [{ id: weekend, recipeIds: [soup.id, bread.id] }],
      remove: [{ id: party, recipeIds: [saved.id, soup.id] }],
    });

    expect(await titles(anna, weekend)).toEqual(["Bread", "Soup"]);
    expect(await titles(anna, party)).toEqual(["Bread"]);
    expect(await open(anna, result.created[0].id)).toMatchObject({ name: "New", visibility: "private", recipeCount: 2 });
    expect(result.added).toEqual([{ id: weekend, recipeIds: [soup.id] }]);
    expect(mine).toEqual([{ resource: "collection" }]);
    expect(theirs).toEqual([{ resource: "collection" }]);

    await done(anna, "collections", { add: result.removed, remove: result.added });
    expect(await titles(anna, party)).toEqual(["Shakshuka", "Soup", "Bread"]);
    expect(await titles(anna, weekend)).toEqual(["Bread"]);
  });

  it("refuses collections of others and one that would be too full", async () => {
    const { anna, ben, soup, bread } = await setup();
    const theirs = await newCollection(ben, "Theirs", { visibility: "household" });
    const mine = await newCollection(anna, "Mine");
    await refused(anna, "collections", { add: [{ id: mine, recipeIds: [soup.id] }, { id: theirs, recipeIds: [soup.id] }] }, 403, "forbidden");

    const [row] = test.ctx.db.select().from(recipes).where(eq(recipes.id, soup.id)).all();
    const copies = Array.from({ length: 499 }, (_, index) => ({ ...row, id: `copy-${index}`, createId: null }));
    test.ctx.db.insert(recipes).values(copies).run();
    await done(anna, "collections", { add: [{ id: mine, recipeIds: copies.map((copy) => copy.id) }] });
    await refused(anna, "collections", { add: [{ id: mine, recipeIds: [soup.id, bread.id] }] }, 409, "collection_full");
    expect(await open(anna, mine)).toMatchObject({ recipeCount: 499 });
  });

  it("lists the own collections with what is in them", async () => {
    const { anna, ben, soup } = await setup();
    await newCollection(ben, "Theirs", { visibility: "household" });
    const mine = await newCollection(anna, "Mine");
    await done(anna, "collections", { add: [{ id: mine, recipeIds: [soup.id] }] });
    expect(await jsonOf(await call(app, anna, "/collections/contents"))).toEqual({ items: [{ id: mine, name: "Mine", visibility: "private", recipeIds: [soup.id] }] });
  });
});

describe("POST /recipes/batch/visibility", () => {
  it("changes what is different, tells everyone who could or can see one of them once, and undoes it", async () => {
    const { anna, ben, mia, soup, bread } = await setup();
    await call(app, mia, `/recipes/${soup.id}/save`, { method: "PUT" });
    const [mine, household, saver] = [listen(anna), listen(ben), listen(mia)];
    const sent = watchWebhooks(anna);
    const result = await done(anna, "visibility", { changes: [{ visibility: "private", recipeIds: [soup.id, bread.id] }] });

    expect(result).toEqual({ before: [{ visibility: "public", recipeIds: [soup.id] }] });
    expect((await call(app, mia, `/recipes/${soup.id}`)).status).toBe(404);
    expect([mine, household, saver]).toEqual([[{ resource: "recipe" }], [{ resource: "recipe" }], [{ resource: "recipe" }]]);
    expect(sent()).toEqual([["recipe.updated", soup.id]]);

    await done(anna, "visibility", { changes: result.before });
    expect((await reload(mia, soup)).visibility).toBe("public");
    expect((await reload(anna, bread)).visibility).toBe("private");
  });

  it("gives savers the current title once the recipe is public again", async () => {
    const { anna, mia, soup } = await setup();
    await call(app, mia, `/recipes/${soup.id}/save`, { method: "PUT" });
    await call(app, anna, `/recipes/${soup.id}`, { method: "PUT", body: { title: "Renamed", language: "en", visibility: "private" } });
    const savedTitle = () => test.ctx.db.select().from(savedRecipes).where(eq(savedRecipes.recipeId, soup.id)).get()?.title;
    expect(savedTitle()).toBe("Soup");
    await done(anna, "visibility", { changes: [{ visibility: "public", recipeIds: [soup.id] }] });
    expect(savedTitle()).toBe("Renamed");
  });

  it("refuses all of it when one recipe belongs to someone else", async () => {
    const { anna, soup, saved } = await setup();
    await refused(anna, "visibility", { changes: [{ visibility: "private", recipeIds: [soup.id, saved.id] }] }, 403, "forbidden");
    expect((await reload(anna, soup)).visibility).toBe("public");
  });
});

describe("POST /recipes/batch/delete", () => {
  it("deletes the own ones for good and only unsaves the others", async () => {
    const { anna, ben, mia, soup, bread, saved } = await setup();
    const label = newLabel("Quick");
    await done(anna, "labels", { add: [{ id: label, recipeIds: [saved.id] }] });
    const [mine, household] = [listen(anna), listen(ben)];
    const sent = watchWebhooks(anna);
    const pictures = spyOn(test.ctx.images, "removeRecipeImages");
    expect(await done(anna, "delete", { recipeIds: [soup.id, bread.id, saved.id] })).toEqual({ deleted: 2, unsaved: 1 });

    expect((await call(app, anna, `/recipes/${soup.id}`)).status).toBe(404);
    expect(await reload(mia, saved)).toMatchObject({ title: "Shakshuka" });
    expect(await reload(anna, saved)).toMatchObject({ saved: false, labelIds: [] });
    // Ben never saw the private bread, so he does not hear of it either
    expect(mine).toEqual([{ resource: "recipe", deletedIds: [soup.id, bread.id] }]);
    expect(household).toEqual([{ resource: "recipe", deletedIds: [soup.id] }]);
    expect(sent()).toEqual([["recipe.deleted", soup.id, bread.id]]);
    expect(pictures.mock.calls).toEqual([[soup.id], [bread.id]]);
  });

  it("refuses all of it when a household recipe is among them", async () => {
    const { anna, soup, shared } = await setup();
    await refused(anna, "delete", { recipeIds: [soup.id, shared.id] }, 403, "forbidden");
    expect((await call(app, anna, `/recipes/${soup.id}`)).status).toBe(200);
  });

  it("counts as done when a picture cannot be removed", async () => {
    const { anna, soup, bread } = await setup();
    spyOn(test.ctx.images, "removeRecipeImages").mockRejectedValueOnce(new Error("disk"));
    expect(await done(anna, "delete", { recipeIds: [soup.id, bread.id] })).toEqual({ deleted: 2, unsaved: 0 });
    expect(test.logs.some((entry) => entry.message.includes("Removing the pictures"))).toBe(true);
  });
});

it("changes 3,000 recipes in one request", async () => {
  const { anna, soup } = await setup();
  const row = test.ctx.db.select().from(recipes).where(eq(recipes.id, soup.id)).get()!;
  const recipeIds = Array.from({ length: 3000 }, (_, index) => `copy-${index}`);
  for (let start = 0; start < recipeIds.length; start += 500) {
    test.ctx.db.insert(recipes).values(recipeIds.slice(start, start + 500).map((id) => ({ ...row, id, createId: null }))).run();
  }
  const { added } = await done(anna, "categories", { add: [{ id: newCategory("Feast"), recipeIds }] });
  expect(added[0].recipeIds).toHaveLength(3000);
  expect((await done(anna, "visibility", { changes: [{ visibility: "private", recipeIds }] })).before[0].recipeIds).toHaveLength(3000);
});

import type { Collection, CollectionListItem, CollectionMembership, CollectionStub, CollectionSummary } from "@risu/shared/collection";
import type { Page } from "@risu/shared/page";
import type { TestUser } from "../test/authHelpers";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { collectionRecipes, collections, images, savedCollections, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { updateSettings } from "../lib/instance/settings";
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
  return { admin, owner, fan };
}

async function createCollection(user: TestUser, name = "Dinners", extra: Record<string, unknown> = {}): Promise<Collection> {
  const response = await call(app, user, "/collections", { body: { name, ...extra } });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const add = (user: TestUser, collection: { id: string }, recipe: { id: string }) => call(app, user, `/collections/${collection.id}/recipes/${recipe.id}`, { method: "PUT" });

/** A public collection holding one public recipe, so it is listed for others */
async function filledCollection(user: TestUser, name: string): Promise<Collection> {
  const collection = await createCollection(user, name, { visibility: "public" });
  await add(user, collection, await createPublicRecipe(app, user, `${name} recipe`));
  return collection;
}
const reload = async (user: TestUser | undefined, collection: { id: string }): Promise<Collection> => jsonOf(await call(app, user, `/collections/${collection.id}`));
const titles = (collection: Collection) => collection.recipes.map((recipe) => recipe.title);

describe("CRUD", () => {
  it("creates a private collection by default and changes it", async () => {
    const { owner } = await setup();
    const created = await createCollection(owner, "  Dinners ", { description: "Fast" });
    expect(created).toMatchObject({ name: "Dinners", description: "Fast", visibility: "private", recipeCount: 0, recipes: [], unavailableRecipeIds: [], hasCover: false, imageVersion: 0, coverRecipe: null, saved: false, owner: { id: owner.id } });
    const patched = await jsonOf(await call(app, owner, `/collections/${created.id}`, { method: "PATCH", body: { name: "Weeknights", visibility: "public" } }));
    expect(patched).toMatchObject({ name: "Weeknights", description: "Fast", visibility: "public" });
    expect(patched.updatedAt >= created.updatedAt).toBe(true);
    expect((await call(app, owner, `/collections/${created.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, owner, `/collections/${created.id}`)).status).toBe(404);
  });

  it("validates bodies", async () => {
    const { owner } = await setup();
    const created = await createCollection(owner);
    for (const body of [{}, { name: "" }, { name: "x".repeat(81) }, { name: "a", visibility: "friends" }, { name: "a", extra: 1 }]) {
      expect((await call(app, owner, "/collections", { body })).status).toBe(400);
    }
    expect((await call(app, owner, `/collections/${created.id}`, { method: "PATCH", body: {} })).status).toBe(400);
    expect((await call(app, owner, `/collections/${created.id}`, { method: "PATCH", body: { visibility: "x" } })).status).toBe(400);
  });

  it("needs an account for everything but reading public ones", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    expect((await call(app, undefined, "/collections")).status).toBe(401);
    expect((await call(app, undefined, "/collections", { body: { name: "a" } })).status).toBe(401);
    expect((await call(app, undefined, `/collections/${collection.id}`, { method: "PATCH", body: { name: "a" } })).status).toBe(401);
    expect((await call(app, undefined, `/collections/${collection.id}/save`, { method: "PUT" })).status).toBe(401);
    expect((await call(app, undefined, `/collections/${collection.id}`, { method: "DELETE" })).status).toBe(401);
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, banned, "/collections")).status).toBe(403);
  });

  it("is the owner's alone: 404 for private ones of others, 403 for public ones", async () => {
    const { owner, fan } = await setup();
    const priv = await createCollection(owner, "Private");
    const pub = await createCollection(owner, "Public", { visibility: "public" });
    const recipe = await createPublicRecipe(app, fan, "Mine");
    for (const method of ["PATCH", "DELETE"]) {
      expect((await call(app, fan, `/collections/${priv.id}`, { method, body: { name: "x" } })).status).toBe(404);
      expect((await call(app, fan, `/collections/${pub.id}`, { method, body: { name: "x" } })).status).toBe(403);
    }
    expect((await add(fan, priv, recipe)).status).toBe(404);
    expect((await add(fan, pub, recipe)).status).toBe(403);
    expect((await call(app, fan, `/collections/${pub.id}/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(403);
    expect((await call(app, fan, `/collections/${pub.id}/order`, { method: "PUT", body: { recipeIds: [] } })).status).toBe(403);
    expect((await reload(owner, pub)).name).toBe("Public");
  });
});

describe("recipes in a collection", () => {
  it("adds own and public recipes in order, once, and removes them", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    const own = await createRecipe(app, owner, { title: "Own", visibility: "private" });
    const theirs = await createPublicRecipe(app, fan, "Theirs");
    expect(titles(await jsonOf(await add(owner, collection, own)))).toEqual(["Own"]);
    expect(titles(await jsonOf(await add(owner, collection, theirs)))).toEqual(["Own", "Theirs"]);
    expect(titles(await jsonOf(await add(owner, collection, own)))).toEqual(["Own", "Theirs"]);
    expect((await reload(owner, collection)).recipeCount).toBe(2);
    expect((await call(app, owner, `/collections/${collection.id}/recipes/${own.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, owner, `/collections/${collection.id}/recipes/${own.id}`, { method: "DELETE" })).status).toBe(204);
    expect(titles(await reload(owner, collection))).toEqual(["Theirs"]);
  });

  it("refuses recipes the owner cannot open", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    const hidden = await createRecipe(app, fan, { title: "Hidden", visibility: "private" });
    expect((await add(owner, collection, hidden)).status).toBe(404);
    expect((await add(owner, collection, { id: "nope" })).status).toBe(404);
    expect((await reload(owner, collection)).recipeCount).toBe(0);
  });

  it("takes recipes of a household member that are shared with the household", async () => {
    const { owner, fan } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const shared = await createRecipe(app, owner, { title: "Shared", visibility: "household" });
    const collection = await createCollection(fan);
    expect((await add(fan, collection, shared)).status).toBe(200);
  });

  it("reorders, and only with every entry exactly once", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const [a, b, c] = [await createPublicRecipe(app, owner, "A"), await createPublicRecipe(app, owner, "B"), await createPublicRecipe(app, owner, "C")];
    for (const recipe of [a, b, c]) {
      await add(owner, collection, recipe);
    }
    const response = await call(app, owner, `/collections/${collection.id}/order`, { method: "PUT", body: { recipeIds: [c.id, a.id, b.id] } });
    expect(titles(await jsonOf(response))).toEqual(["C", "A", "B"]);
    expect(titles(await reload(owner, collection))).toEqual(["C", "A", "B"]);
    for (const recipeIds of [[a.id, b.id], [a.id, a.id, b.id], [a.id, b.id, "nope"], [a.id, b.id, c.id, c.id]]) {
      expect((await call(app, owner, `/collections/${collection.id}/order`, { method: "PUT", body: { recipeIds } })).status).toBe(400);
    }
    // New entries go to the end
    const d = await createPublicRecipe(app, owner, "D");
    expect(titles(await jsonOf(await add(owner, collection, d)))).toEqual(["C", "A", "B", "D"]);
  });

  it("saves details, additions, removals and the order in one go", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const [soup, stew, cake, tart] = await Promise.all(["Soup", "Stew", "Cake", "Tart"].map((title) => createRecipe(app, owner, { title })));
    for (const recipe of [soup!, stew!, cake!]) await add(owner, collection, recipe);
    const body = { name: "Weeknights", visibility: "public", recipes: { add: [tart!.id], remove: [stew!.id], order: [tart!.id, cake!.id, soup!.id] } };
    const saved = await jsonOf(await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body }));
    expect(saved).toMatchObject({ name: "Weeknights", visibility: "public" });
    expect(titles(saved)).toEqual(["Tart", "Cake", "Soup"]);
    // The same again, as after an answer that got lost
    expect(titles(await jsonOf(await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body })))).toEqual(["Tart", "Cake", "Soup"]);
  });

  it("keeps entries the order does not name after the others, and skips ids that are gone", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const [soup, stew, cake] = await Promise.all(["Soup", "Stew", "Cake"].map((title) => createRecipe(app, owner, { title })));
    for (const recipe of [soup!, stew!, cake!]) await add(owner, collection, recipe);
    const response = await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { recipes: { order: ["gone", cake!.id, soup!.id] } } });
    expect(titles(await jsonOf(response))).toEqual(["Cake", "Soup", "Stew"]);
  });

  it("changes nothing at all when one of the added recipes cannot be opened", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    const soup = await createRecipe(app, owner, { title: "Soup" });
    await add(owner, collection, soup);
    const secret = await createRecipe(app, fan, { title: "Secret" });
    const response = await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "New", recipes: { add: [secret.id], remove: [soup.id] } } });
    expect(response.status).toBe(404);
    expect((await jsonOf(response)).error).toBe("recipes_gone");
    const after = await reload(owner, collection);
    expect(after.name).toBe("Dinners");
    expect(titles(after)).toEqual(["Soup"]);
  });

  it("takes out an entry its owner cannot open anymore, and wants every recipe named once", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    const recipe = await createPublicRecipe(app, fan, "Shared");
    await add(owner, collection, recipe);
    await updateRecipe(app, fan, recipe, { visibility: "private" });
    expect((await reload(owner, collection)).unavailableRecipeIds).toEqual([recipe.id]);
    expect((await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { recipes: { remove: [recipe.id, recipe.id] } } })).status).toBe(400);
    const saved = await jsonOf(await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { recipes: { remove: [recipe.id] } } }));
    expect(saved.unavailableRecipeIds).toEqual([]);
  });

  it("uses the first recipe with a picture as the cover", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const plain = await createPublicRecipe(app, owner, "Plain");
    const pretty = await createPublicRecipe(app, owner, "Pretty");
    await add(owner, collection, plain);
    await add(owner, collection, pretty);
    const response = await uploadPicture(app, owner, `/recipes/${pretty.id}/cover`, await photoWithGps());
    expect(response.status).toBe(200);
    expect((await call(app, owner, `/recipes/${pretty.id}/cover/position`, { method: "PUT", body: { x: 30, y: 70 } })).status).toBe(200);
    const loaded = await reload(owner, collection);
    expect(loaded.coverRecipe).toEqual({ id: pretty.id, hasCover: true, coverPosition: { x: 30, y: 70 }, imageVersion: expect.any(Number) });
    expect(loaded.coverRecipe!.imageVersion).toBeGreaterThan(0);
  });

  it("lists my collections for the add sheet, with whether each holds the recipe", async () => {
    const { owner, fan } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const a = await createCollection(owner, "A");
    await createCollection(owner, "B", { visibility: "public" });
    await createCollection(fan, "Theirs");
    await add(owner, a, recipe);
    const items = (await jsonOf(await call(app, owner, `/recipes/${recipe.id}/collections`))).items as CollectionMembership[];
    expect(items.map((item) => [item.name, item.contains, item.recipeCount]).sort()).toEqual([["A", true, 1], ["B", false, 0]]);
    expect((await call(app, fan, `/recipes/${recipe.id}/collections`)).status).toBe(200);
    const priv = await createRecipe(app, owner, { title: "Secret", visibility: "private" });
    expect((await call(app, fan, `/recipes/${priv.id}/collections`)).status).toBe(404);
    expect((await call(app, undefined, `/recipes/${recipe.id}/collections`)).status).toBe(401);
  });
});

describe("the collection's own cover picture", () => {
  const putCover = async (user: TestUser | undefined, collection: { id: string }) =>
    uploadPicture(app, user, `/collections/${collection.id}/cover`, await photoWithGps());
  const coverFile = (collection: { id: string }, file = "cover") => join(test.ctx.config.storage.images_dir, "collections", collection.id, `${file}.webp`);
  const image = (user: TestUser | undefined, collection: { id: string }, file = "cover") => app.request(`/api/v1/images/collections/${collection.id}/${file}`, { headers: user ? { cookie: user.cookie } : {} });

  it("lets the owner upload one, shown instead of the first recipe's picture, and remove it again", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    expect(collection).toMatchObject({ hasCover: false, imageVersion: 0 });
    const response = await putCover(owner, collection);
    expect(response.status).toBe(200);
    const uploaded = (await jsonOf(response)) as Collection;
    expect(uploaded.hasCover).toBe(true);
    expect(uploaded.imageVersion).toBeGreaterThan(0);
    expect(existsSync(coverFile(collection))).toBe(true);
    expect(existsSync(coverFile(collection, "cover-thumb"))).toBe(true);
    const picture = await image(owner, collection);
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/webp");
    expect((await image(owner, collection, "cover-thumb")).status).toBe(200);
    // Listed with it too
    const items = (await jsonOf(await call(app, owner, "/collections"))).items as CollectionSummary[];
    expect(items[0]).toMatchObject({ id: collection.id, hasCover: true, imageVersion: uploaded.imageVersion });

    const removed = await call(app, owner, `/collections/${collection.id}/cover`, { method: "DELETE" });
    expect(removed.status).toBe(200);
    expect(await jsonOf(removed)).toMatchObject({ hasCover: false, imageVersion: 0 });
    expect(existsSync(coverFile(collection))).toBe(false);
    expect((await image(owner, collection)).status).toBe(404);
    // Removing it again changes nothing
    expect((await call(app, owner, `/collections/${collection.id}/cover`, { method: "DELETE" })).status).toBe(200);
  });

  it("keeps which part of it shows, until another one takes its place", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "Open", { visibility: "public" });
    const position = (user: TestUser | undefined, body: unknown) => call(app, user, `/collections/${collection.id}/cover/position`, { method: "PUT", body });
    expect((await position(owner, { x: 10, y: 90 })).status).toBe(404);
    const { imageVersion } = (await jsonOf(await putCover(owner, collection))) as Collection;
    expect(await jsonOf(await position(owner, { x: 10, y: 90 }))).toMatchObject({ hasCover: true, coverPosition: { x: 10, y: 90 }, imageVersion });
    expect((await position(fan, { x: 0, y: 0 })).status).toBe(403);
    expect((await position(undefined, { x: 0, y: 0 })).status).toBe(401);
    expect((await position(owner, { x: 10, y: 101 })).status).toBe(400);
    expect((await reload(fan, collection)).coverPosition).toEqual({ x: 10, y: 90 });
    expect(await jsonOf(await putCover(owner, collection))).toMatchObject({ coverPosition: { x: 50, y: 50 } });
  });

  it("is only for the owner to change: 404 where the collection cannot be opened, 403 where it can, 401 logged out", async () => {
    const { owner, fan } = await setup();
    const hidden = await createCollection(owner, "Hidden");
    const open = await createCollection(owner, "Open", { visibility: "public" });
    expect((await putCover(fan, hidden)).status).toBe(404);
    expect((await putCover(fan, open)).status).toBe(403);
    expect((await call(app, fan, `/collections/${open.id}/cover`, { method: "DELETE" })).status).toBe(403);
    expect((await putCover(undefined, open)).status).toBe(401);
    expect((await call(app, owner, "/collections/nope/cover", { method: "DELETE" })).status).toBe(404);
  });

  it("shows a household collection's cover to the household, which may not change it, and admins get no more than anyone", async () => {
    const { admin, owner, fan } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const shared = await createCollection(owner, "Ours", { visibility: "household" });
    const hidden = await createCollection(owner, "Mine");
    await putCover(owner, shared);
    await putCover(owner, hidden);
    expect((await image(fan, shared)).status).toBe(200);
    expect((await image(fan, shared, "cover-thumb")).status).toBe(200);
    expect((await putCover(fan, shared)).status).toBe(403);
    expect((await call(app, fan, `/collections/${shared.id}/cover`, { method: "DELETE" })).status).toBe(403);
    expect((await image(fan, hidden)).status).toBe(404);
    expect((await image(admin, shared)).status).toBe(404);
    expect((await image(admin, hidden)).status).toBe(404);
    expect((await putCover(admin, hidden)).status).toBe(404);
    expect((await call(app, admin, `/collections/${hidden.id}/cover`, { method: "DELETE" })).status).toBe(404);
    expect((await reload(owner, shared)).hasCover).toBe(true);
  });

  it("leaves no files behind when the collection is deleted while its cover is being saved", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const save = test.ctx.images.save.bind(test.ctx.images);
    test.ctx.images.save = async (ref, ...rest) => {
      const saved = await save(ref, ...rest);
      // Between the cover and its thumbnail
      if (ref.kind === "collection-cover") {
        expect((await call(app, owner, `/collections/${collection.id}`, { method: "DELETE" })).status).toBe(204);
      }
      return saved;
    };
    expect((await putCover(owner, collection)).status).toBe(404);
    expect(existsSync(coverFile(collection))).toBe(false);
    expect(existsSync(coverFile(collection, "cover-thumb"))).toBe(false);
    expect(test.ctx.db.select().from(images).where(eq(images.ownerType, "collection")).all()).toEqual([]);
  });

  it("refuses a file that is not a picture", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    const response = await uploadPicture(app, owner, `/collections/${collection.id}/cover`, new TextEncoder().encode("not a picture"));
    expect(response.status).toBe(415);
    expect((await reload(owner, collection)).hasCover).toBe(false);
  });

  it("shows to whoever may open the collection: visitors of a public one, nobody else for a private one", async () => {
    const { owner, fan } = await setup();
    const open = await createCollection(owner, "Open", { visibility: "public" });
    const hidden = await createCollection(owner, "Hidden");
    await putCover(owner, open);
    await putCover(owner, hidden);
    updateSettings(test.ctx, { publicContent: true });
    expect((await image(fan, open)).status).toBe(200);
    const visitor = await image(undefined, open);
    expect(visitor.status).toBe(200);
    expect(visitor.headers.get("cache-control")).toContain("public");
    expect((await image(fan, hidden)).status).toBe(404);
    expect((await image(undefined, hidden)).status).toBe(404);
    expect((await image(owner, hidden)).headers.get("cache-control")).toContain("private");
    expect((await reload(fan, open)).hasCover).toBe(true);
    updateSettings(test.ctx, { publicContent: false });
    expect((await image(undefined, open)).status).toBe(404);
  });

  it("goes with the collection and with the account", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    await putCover(owner, collection);
    expect((await call(app, owner, `/collections/${collection.id}`, { method: "DELETE" })).status).toBe(204);
    expect(existsSync(coverFile(collection))).toBe(false);
    expect(test.ctx.db.select().from(images).where(eq(images.ownerType, "collection")).all()).toEqual([]);

    const kept = await createCollection(owner, "Kept");
    await putCover(owner, kept);
    await deleteAccount(test.ctx, owner.id);
    expect(existsSync(coverFile(kept))).toBe(false);
    expect(test.ctx.db.select().from(images).where(eq(images.ownerType, "collection")).all()).toEqual([]);
  });
});

describe("what a viewer sees", () => {
  it("hides private recipes of others from the title, the count and the list", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "Mixed", { visibility: "public" });
    const open = await createPublicRecipe(app, owner, "Open");
    const secret = await createRecipe(app, owner, { title: "Secret", visibility: "private" });
    const household = await createRecipe(app, owner, { title: "Household", visibility: "household" });
    for (const recipe of [open, secret, household]) {
      await add(owner, collection, recipe);
    }
    const mine = await reload(owner, collection);
    expect(titles(mine)).toEqual(["Open", "Secret", "Household"]);
    expect(mine.recipeCount).toBe(3);
    const seen = await reload(fan, collection);
    expect(titles(seen)).toEqual(["Open"]);
    expect(seen.recipeCount).toBe(1);
    expect(seen.unavailableRecipeIds).toEqual([]);
    expect(JSON.stringify(seen)).not.toContain("Secret");
    expect(JSON.stringify(seen)).not.toContain(secret.id);
    const listed = (await jsonOf(await call(app, fan, "/collections/public"))) as Page<CollectionSummary>;
    expect(listed.items[0].recipeCount).toBe(1);
    expect(JSON.stringify(listed)).not.toContain("Secret");
  });

  it("shows the owner entries they cannot open anymore by id only, and lets them remove them", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    const theirs = await createPublicRecipe(app, fan, "Theirs");
    const own = await createPublicRecipe(app, owner, "Own");
    await add(owner, collection, theirs);
    await add(owner, collection, own);
    await updateRecipe(app, fan, theirs, { visibility: "private" });
    const loaded = await reload(owner, collection);
    expect(titles(loaded)).toEqual(["Own"]);
    expect(loaded.recipeCount).toBe(1);
    expect(loaded.unavailableRecipeIds).toEqual([theirs.id]);
    expect(JSON.stringify(loaded)).not.toContain("Theirs");
    // The order must still name it
    expect((await call(app, owner, `/collections/${collection.id}/order`, { method: "PUT", body: { recipeIds: [own.id] } })).status).toBe(400);
    expect((await call(app, owner, `/collections/${collection.id}/order`, { method: "PUT", body: { recipeIds: [own.id, theirs.id] } })).status).toBe(200);
    await call(app, owner, `/collections/${collection.id}/recipes/${theirs.id}`, { method: "DELETE" });
    expect((await reload(owner, collection)).unavailableRecipeIds).toEqual([]);
  });

  it("hides public recipes of a banned owner inside someone else's collection, until the ban ends", async () => {
    const { owner, fan } = await setup();
    const third = await createTestUser(test.ctx);
    const collection = await createCollection(owner, "Mixed", { visibility: "public" });
    const theirs = await createPublicRecipe(app, fan, "Theirs");
    const own = await createPublicRecipe(app, owner, "Own");
    await add(owner, collection, theirs);
    await add(owner, collection, own);
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, fan.id)).run();
    const seen = await reload(third, collection);
    expect(titles(seen)).toEqual(["Own"]);
    expect(seen.recipeCount).toBe(1);
    expect(JSON.stringify(seen)).not.toContain(theirs.id);
    expect(((await jsonOf(await call(app, third, "/collections/public"))) as Page<CollectionSummary>).items[0].recipeCount).toBe(1);
    // The owner of the collection sees it as an entry they cannot open
    expect((await reload(owner, collection)).unavailableRecipeIds).toEqual([theirs.id]);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, fan.id)).run();
    expect(titles(await reload(third, collection))).toEqual(["Theirs", "Own"]);
  });

  it("leaves public collections with nothing the viewer can open out of the listings, except for their owner", async () => {
    const { owner, fan } = await setup();
    const third = await createTestUser(test.ctx);
    const empty = await createCollection(owner, "Empty", { visibility: "public" });
    const hidden = await createCollection(owner, "Hidden recipes", { visibility: "public" });
    await add(owner, hidden, await createRecipe(app, owner, { title: "Secret", visibility: "private" }));
    const household = await createCollection(owner, "Household", { visibility: "public" });
    await add(owner, household, await createRecipe(app, owner, { title: "Ours", visibility: "household" }));
    const banned = await createCollection(owner, "Banned", { visibility: "public" });
    await add(owner, banned, await createPublicRecipe(app, third, "By a banned cook"));
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, third.id)).run();
    // Paging and the total only count what is listed
    const filled: Collection[] = [];
    for (const name of ["One", "Two", "Three"]) {
      filled.push(await filledCollection(owner, name));
    }
    const names = async (user: TestUser | undefined, query = "") => {
      const page = (await jsonOf(await call(app, user, `/collections/public?ownerId=${owner.id}${query}`))) as Page<CollectionSummary>;
      return { names: page.items.map((item) => item.name).toSorted(), total: page.total };
    };
    expect(await names(fan)).toEqual({ names: ["One", "Three", "Two"], total: 3 });
    expect((await names(fan, "&pageSize=2&page=2")).total).toBe(3);
    expect((await names(fan, "&pageSize=2&page=2")).names).toHaveLength(1);
    expect((await names(owner)).total).toBe(7);
    updateSettings(test.ctx, { publicContent: true });
    expect((await names(undefined)).total).toBe(3);
    // A household member can open the household recipe
    createHousehold(test.ctx, [owner, fan]);
    expect((await names(fan)).names).toEqual(["Household", "One", "Three", "Two"]);
    // The collection itself still opens by link
    expect((await call(app, fan, `/collections/${empty.id}`)).status).toBe(200);
  });

  it("narrows the public collections by part of the name, any case, with LIKE characters taken literally", async () => {
    const { owner, fan } = await setup();
    for (const name of ["Weeknight dinners", "Sunday baking", "100% vegan", "Week_end"]) {
      await filledCollection(owner, name);
    }
    const names = async (q: string) => ((await jsonOf(await call(app, fan, `/collections/public?q=${encodeURIComponent(q)}`))) as Page<CollectionSummary>).items.map((item) => item.name).toSorted();
    expect(await names("WEEK")).toEqual(["Week_end", "Weeknight dinners"]);
    expect(await names("%")).toEqual(["100% vegan"]);
    expect(await names("k_")).toEqual(["Week_end"]);
    expect(await names("  ")).toHaveLength(4);
  });

  it("keeps private collections to the owner", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner);
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    expect((await call(app, undefined, `/collections/${collection.id}`)).status).toBe(404);
    expect((await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" })).status).toBe(404);
    expect((await call(app, owner, "/collections/nope")).status).toBe(404);
  });

  it("follows the instance setting for visitors", async () => {
    const { owner } = await setup();
    const collection = await filledCollection(owner, "Open");
    updateSettings(test.ctx, { publicContent: false });
    expect((await call(app, undefined, `/collections/${collection.id}`)).status).toBe(404);
    expect((await call(app, undefined, "/collections/public")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect((await call(app, undefined, `/collections/${collection.id}`)).status).toBe(200);
    expect(((await jsonOf(await call(app, undefined, "/collections/public"))) as Page<CollectionSummary>).total).toBe(1);
  });

  it("lists public collections for Discover and for one owner's profile, newest change first", async () => {
    const { owner, fan } = await setup();
    const first = await filledCollection(owner, "First");
    await createCollection(owner, "Hidden");
    await filledCollection(fan, "Fans");
    await call(app, owner, `/collections/${first.id}`, { method: "PATCH", body: { description: "touched" } });
    // Changes within one millisecond tie, which would make the order depend on the ids
    test.ctx.db.update(collections).set({ updatedAt: new Date(Date.now() + 60_000) }).where(eq(collections.id, first.id)).run();
    const all = (await jsonOf(await call(app, fan, "/collections/public"))) as Page<CollectionSummary>;
    expect(all.items.map((item) => item.name)).toEqual(["First", "Fans"]);
    expect(all.total).toBe(2);
    const profile = (await jsonOf(await call(app, fan, `/collections/public?ownerId=${owner.id}`))) as Page<CollectionSummary>;
    expect(profile.items.map((item) => item.name)).toEqual(["First"]);
    const paged = (await jsonOf(await call(app, fan, "/collections/public?pageSize=1&page=2"))) as Page<CollectionSummary>;
    expect(paged.items).toHaveLength(1);
    expect(paged.total).toBe(2);
  });

  it("hides the collections of a banned owner, until the ban ends", async () => {
    const { owner, fan } = await setup();
    const collection = await filledCollection(owner, "Open");
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, owner.id)).run();
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    expect(((await jsonOf(await call(app, fan, "/collections/public"))) as Page<CollectionSummary>).total).toBe(0);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, owner.id)).run();
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(200);
    expect(((await jsonOf(await call(app, fan, "/collections/public"))) as Page<CollectionSummary>).total).toBe(1);
  });

  it("lists the collections of owners whose ban flag is unset, and of owners whose ban has run out", async () => {
    const { owner, fan } = await setup();
    const collection = await filledCollection(owner, "Open");
    const total = async () => ((await jsonOf(await call(app, fan, "/collections/public"))) as Page<CollectionSummary>).total;
    test.ctx.db.update(userTable).set({ banned: null }).where(eq(userTable.id, owner.id)).run();
    expect(await total()).toBe(1);
    test.ctx.db.update(userTable).set({ banned: true, banExpires: new Date(Date.now() - 1000) }).where(eq(userTable.id, owner.id)).run();
    expect(await total()).toBe(1);
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(200);
    test.ctx.db.update(userTable).set({ banExpires: new Date(Date.now() + 60_000) }).where(eq(userTable.id, owner.id)).run();
    expect(await total()).toBe(0);
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
  });
});

describe("household collections", () => {
  async function sharedCollection(owner: TestUser) {
    const collection = await createCollection(owner, "Christmas", { visibility: "household" });
    await add(owner, collection, await createRecipe(app, owner, { title: "Roast", visibility: "household" }));
    await add(owner, collection, await createRecipe(app, owner, { title: "Secret", visibility: "private" }));
    await add(owner, collection, await createPublicRecipe(app, owner, "Cookies"));
    return collection;
  }

  it("opens for the owner's household members, with the recipes they may open, and for nobody else", async () => {
    const { owner, fan, admin } = await setup();
    const outsider = await createTestUser(test.ctx);
    createHousehold(test.ctx, [owner, fan]);
    const collection = await sharedCollection(owner);
    expect(collection.visibility).toBe("household");
    const seen = await reload(fan, collection);
    expect(seen).toMatchObject({ name: "Christmas", visibility: "household", owner: { id: owner.id }, recipeCount: 2, saved: false, unavailableRecipeIds: [] });
    expect(titles(seen)).toEqual(["Roast", "Cookies"]);
    expect(JSON.stringify(seen)).not.toContain("Secret");
    // Not in the household (also not the admin), signed out, even with the public content switch on: 404
    for (const viewer of [outsider, admin, undefined]) {
      expect((await call(app, viewer, `/collections/${collection.id}`)).status).toBe(404);
    }
    updateSettings(test.ctx, { publicContent: true });
    expect((await call(app, undefined, `/collections/${collection.id}`)).status).toBe(404);
    // Read only for the members
    expect((await call(app, fan, `/collections/${collection.id}`, { method: "PATCH", body: { name: "Mine" } })).status).toBe(403);
    expect((await add(fan, collection, await createPublicRecipe(app, fan, "Mine"))).status).toBe(403);
    expect((await call(app, fan, `/collections/${collection.id}`, { method: "DELETE" })).status).toBe(403);
    expect((await call(app, outsider, `/collections/${collection.id}`, { method: "PATCH", body: { name: "Mine" } })).status).toBe(404);
  });

  it("is closed again for someone who leaves the household, or when it goes private", async () => {
    const { owner, fan } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const collection = await sharedCollection(owner);
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(200);
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "private" } });
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "household" } });
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(200);
    await call(app, fan, "/household/leave", { method: "POST" });
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    expect(((await jsonOf(await call(app, fan, "/collections"))).items as CollectionListItem[])).toEqual([]);
  });

  it("is listed for the other members, in the list and as its own source, and never in the public lists", async () => {
    const { owner, fan } = await setup();
    const outsider = await createTestUser(test.ctx);
    createHousehold(test.ctx, [owner, fan]);
    const collection = await sharedCollection(owner);
    await createCollection(owner, "Private one");
    await createCollection(fan, "Fan's");
    const names = async (user: TestUser, query = "") => ((await jsonOf(await call(app, user, `/collections${query}`))).items as CollectionSummary[]).map((item) => item.name).toSorted();
    expect(await names(fan)).toEqual(["Christmas", "Fan's"]);
    expect(await names(fan, "?source=household")).toEqual(["Christmas"]);
    expect(await names(fan, "?source=own")).toEqual(["Fan's"]);
    expect(await names(fan, "?source=saved")).toEqual([]);
    // The owner lists it once, as their own
    expect(await names(owner)).toEqual(["Christmas", "Private one"]);
    expect(await names(owner, "?source=household")).toEqual([]);
    expect(await names(outsider)).toEqual([]);
    for (const viewer of [fan, outsider]) {
      expect(((await jsonOf(await call(app, viewer, "/collections/public"))) as Page<CollectionSummary>).items).toEqual([]);
    }
    // It appears in the membership list of the add sheet for the owner only
    expect((((await jsonOf(await call(app, fan, `/recipes/${(await reload(owner, collection)).recipes[0].id}/collections`))).items) as CollectionMembership[]).map((item) => item.name)).toEqual(["Fan's"]);
  });

  it("cannot be saved, also not by household members", async () => {
    const { owner, fan } = await setup();
    createHousehold(test.ctx, [owner, fan]);
    const collection = await sharedCollection(owner);
    expect((await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" })).status).toBe(400);
    expect(test.ctx.db.select().from(savedCollections).all()).toEqual([]);
  });

  it("tells the household's devices when it changes, is shared or stops being shared", async () => {
    const { owner, fan } = await setup();
    const householdId = createHousehold(test.ctx, [owner, fan]);
    const collection = await createCollection(owner, "C");
    const events = listen(test.ctx, [householdTopic(householdId)]);
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "household" } });
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "D" } });
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "private" } });
    // Private now and before: nothing to tell
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "E" } });
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "household" } });
    await call(app, owner, `/collections/${collection.id}`, { method: "DELETE" });
    expect(events).toHaveLength(5);
    expect(events.every((event) => JSON.stringify(event.payload) === JSON.stringify({ resource: "collection", id: collection.id }))).toBe(true);
  });

  it("keeps a saved collection that goes household away from people outside the household", async () => {
    const { owner, fan } = await setup();
    const collection = await filledCollection(owner, "Public once");
    await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" });
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "household" } });
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    const [stub] = (await jsonOf(await call(app, fan, "/collections"))).items as CollectionStub[];
    expect(stub).toMatchObject({ id: collection.id, available: false });
  });
});

describe("long lists", () => {
  it("asks the database the same number of questions for one collection and for many", async () => {
    const { owner, fan } = await setup();
    const countQueries = async (user: TestUser, path: string) => {
      const prepare = spyOn(test.ctx.db.$client, "prepare");
      expect((await call(app, user, path)).status).toBe(200);
      const queries = prepare.mock.calls.length;
      prepare.mockRestore();
      return queries;
    };
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const paths = ["/collections", "/collections/public", `/recipes/${recipe.id}/collections`];
    const fill = async (name: string) => {
      await call(app, fan, `/collections/${(await filledCollection(owner, name)).id}/save`, { method: "PUT" });
    };
    await fill("First");
    const countAll = async () => {
      const counts: number[] = [];
      for (const path of paths) {
        counts.push(await countQueries(owner, path), await countQueries(fan, path));
      }
      return counts;
    };
    const few = await countAll();
    for (let index = 0; index < 5; index++) {
      await fill(`More ${index}`);
    }
    expect(await countAll()).toEqual(few);
  });
});

describe("saving", () => {
  it("saves someone else's public collection and lists it with the own ones", async () => {
    const { owner, fan } = await setup();
    const theirs = await createCollection(owner, "Theirs", { visibility: "public" });
    await createCollection(fan, "Mine");
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await add(owner, theirs, recipe);
    expect((await reload(fan, theirs)).saved).toBe(false);
    const response = await call(app, fan, `/collections/${theirs.id}/save`, { method: "PUT" });
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).saved).toBe(true);
    expect((await call(app, fan, `/collections/${theirs.id}/save`, { method: "PUT" })).status).toBe(200);
    expect(test.ctx.db.select().from(savedCollections).all()).toHaveLength(1);
    const list = async (query = "") => ((await jsonOf(await call(app, fan, `/collections${query}`))).items as CollectionSummary[]).map((item) => [item.name, item.saved]);
    expect((await list()).sort()).toEqual([["Mine", false], ["Theirs", true]]);
    expect(await list("?source=own")).toEqual([["Mine", false]]);
    expect(await list("?source=saved")).toEqual([["Theirs", true]]);
    // It follows the owner's changes
    await call(app, owner, `/collections/${theirs.id}`, { method: "PATCH", body: { name: "Renamed" } });
    expect(await list("?source=saved")).toEqual([["Renamed", true]]);
    expect((await call(app, fan, `/collections/${theirs.id}/save`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, fan, `/collections/${theirs.id}/save`, { method: "DELETE" })).status).toBe(204);
    expect(await list("?source=saved")).toEqual([]);
  });

  it("keeps names given while private from the savers' stubs", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "Dinners", { visibility: "public" });
    await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" });
    const stubName = async () => ((await jsonOf(await call(app, fan, "/collections?source=saved"))).items as CollectionStub[])[0].name;
    expect((await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "Going away", visibility: "private" } })).status).toBe(200);
    expect(await stubName()).toBe("Dinners");
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "Secret plans" } });
    expect(await stubName()).toBe("Dinners");
    expect(test.ctx.db.select().from(savedCollections).get()!.name).toBe("Dinners");
    // Public again, savers see the current name and keep it when it goes private once more
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "public" } });
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "private" } });
    expect(await stubName()).toBe("Secret plans");
  });

  it("refuses own and private collections", async () => {
    const { owner, fan } = await setup();
    const pub = await createCollection(owner, "Public", { visibility: "public" });
    expect((await call(app, owner, `/collections/${pub.id}/save`, { method: "PUT" })).status).toBe(400);
    expect((await call(app, fan, "/collections/nope/save", { method: "PUT" })).status).toBe(404);
  });

  it("turns into a stub when the collection goes private, deleted or the owner is deleted, and comes back", async () => {
    const { owner, fan } = await setup();
    const hidden = await createCollection(owner, "Hidden", { visibility: "public" });
    const gone = await createCollection(owner, "Gone", { visibility: "public" });
    const kept = await createCollection(owner, "Kept", { visibility: "public" });
    for (const collection of [hidden, gone, kept]) {
      await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" });
    }
    await call(app, owner, `/collections/${hidden.id}`, { method: "PATCH", body: { visibility: "private" } });
    await call(app, owner, `/collections/${gone.id}`, { method: "DELETE" });
    const items = async () => (await jsonOf(await call(app, fan, "/collections"))).items as CollectionListItem[];
    let loaded = await items();
    expect(loaded.map((item) => item.name)).toEqual(["Kept", expect.any(String), expect.any(String)]);
    const stubs = loaded.slice(1) as CollectionStub[];
    expect(stubs.map((stub) => [stub.name, stub.available]).sort()).toEqual([["Gone", false], ["Hidden", false]]);
    expect(Object.keys(stubs[0]).sort()).toEqual(["available", "id", "name", "owner", "savedAt"]);
    await call(app, owner, `/collections/${hidden.id}`, { method: "PATCH", body: { visibility: "public" } });
    loaded = await items();
    expect(loaded.filter((item) => !("available" in item)).map((item) => item.name).sort()).toEqual(["Hidden", "Kept"]);
    // The owner's account goes: the entries stay as "Deleted user"
    await deleteAccount(test.ctx, owner.id);
    const after = await items();
    expect(after.every((item) => "available" in item && item.owner.displayName === "Deleted user")).toBe(true);
    expect(after).toHaveLength(3);
  });
});

describe("cleanup", () => {
  it("drops entries with a deleted recipe", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "C", { visibility: "public" });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const other = await createPublicRecipe(app, owner, "Stew");
    await add(owner, collection, recipe);
    await add(owner, collection, other);
    await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" });
    expect(titles(await reload(fan, collection))).toEqual(["Stew"]);
    expect(test.ctx.db.select().from(collectionRecipes).all()).toHaveLength(1);
  });

  it("removes the collections of a deleted account, public ones too, while their public recipes stay", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "C", { visibility: "public" });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    await add(owner, collection, recipe);
    const mine = await createCollection(fan, "Fans");
    await add(fan, mine, recipe);
    await deleteAccount(test.ctx, owner.id);
    expect(test.ctx.db.select().from(collections).all().map((row) => row.name)).toEqual(["Fans"]);
    expect(test.ctx.db.select().from(collectionRecipes).all()).toHaveLength(1);
    expect((await call(app, fan, `/collections/${collection.id}`)).status).toBe(404);
    expect(titles(await reload(fan, mine))).toEqual(["Soup"]);
  });

  it("removes a collection's entries with it", async () => {
    const { owner } = await setup();
    const collection = await createCollection(owner);
    await add(owner, collection, await createPublicRecipe(app, owner, "Soup"));
    await call(app, owner, `/collections/${collection.id}`, { method: "DELETE" });
    expect(test.ctx.db.select().from(collectionRecipes).all()).toEqual([]);
  });
});

describe("live updates", () => {
  it("tells the owner's devices and the savers", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "C", { visibility: "public" });
    await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" });
    const recipe = await createPublicRecipe(app, owner, "Soup");
    const ownerEvents = listen(test.ctx, [userTopic(owner.id)]);
    const fanEvents = listen(test.ctx, [userTopic(fan.id)]);
    await add(owner, collection, recipe);
    await call(app, owner, `/collections/${collection.id}`, { method: "PATCH", body: { name: "D" } });
    await call(app, owner, `/collections/${collection.id}/order`, { method: "PUT", body: { recipeIds: [recipe.id] } });
    await call(app, owner, `/collections/${collection.id}/recipes/${recipe.id}`, { method: "DELETE" });
    await call(app, owner, `/collections/${collection.id}`, { method: "DELETE" });
    const payload = { resource: "collection", id: collection.id };
    for (const events of [ownerEvents, fanEvents]) {
      expect(events).toHaveLength(5);
      expect(events.every((event) => JSON.stringify(event.payload) === JSON.stringify(payload))).toBe(true);
    }
  });

  it("tells the saver's own devices when they save and unsave", async () => {
    const { owner, fan } = await setup();
    const collection = await createCollection(owner, "C", { visibility: "public" });
    const events = listen(test.ctx, [userTopic(fan.id)]);
    await call(app, fan, `/collections/${collection.id}/save`, { method: "PUT" });
    await call(app, fan, `/collections/${collection.id}/save`, { method: "DELETE" });
    expect(events).toHaveLength(2);
  });
});

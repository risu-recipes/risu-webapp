import type { Collection, CollectionListItem } from "@risu/shared/collection";
import type { TestUser } from "../test/authHelpers";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../app";
import { reports } from "../db/schema";
import { call, createRecipe } from "../test/apiHelpers";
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

async function createCollection(user: TestUser, name: string, visibility = "private"): Promise<Collection> {
  return jsonOf(await call(app, user, "/collections", { body: { name, visibility } }));
}

/** Anna with two own collections, a public one of Mia's she saved and one Ben shares with her household; `hidden` is Mia's private one */
async function setup() {
  await createTestUser(test.ctx);
  const [anna, ben, mia] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
  createHousehold(test.ctx, [anna, ben]);
  const weeknights = await createCollection(anna, "Weeknights");
  const party = await createCollection(anna, "Party", "household");
  const saved = await createCollection(mia, "Ramen", "public");
  const shared = await createCollection(ben, "Grill", "household");
  const hidden = await createCollection(mia, "Secret");
  expect((await call(app, anna, `/collections/${saved.id}/save`, { method: "PUT" })).status).toBe(200);
  return { anna, ben, mia, weeknights, party, saved, shared, hidden };
}

const batch = (user: TestUser | undefined, action: string, body: unknown) => call(app, user, `/collections/batch/${action}`, { body });

async function listOf(user: TestUser): Promise<string[]> {
  const { items }: { items: CollectionListItem[] } = await jsonOf(await call(app, user, "/collections"));
  return items.map((item) => item.name).sort();
}

async function visibilityOf(user: TestUser, { id }: { id: string }): Promise<string> {
  const collection: Collection = await jsonOf(await call(app, user, `/collections/${id}`));
  return collection.visibility;
}

async function done(user: TestUser, action: string, body: unknown) {
  const response = await batch(user, action, body);
  expect(response.status).toBe(200);
  return jsonOf(response);
}

async function refused(user: TestUser | undefined, action: string, body: unknown, status: number, code: string) {
  const response = await batch(user, action, body);
  expect([response.status, (await jsonOf(response)).error]).toEqual([status, code]);
}

describe("visibility of many collections", () => {
  it("changes them together, says what they were, and that undoes it", async () => {
    const { anna, weeknights, party } = await setup();
    const collectionIds = [weeknights.id, party.id];
    const { before } = await done(anna, "visibility", { changes: [{ visibility: "public", collectionIds }] });
    expect(before).toEqual([{ visibility: "private", collectionIds: [weeknights.id] }, { visibility: "household", collectionIds: [party.id] }]);
    expect([await visibilityOf(anna, weeknights), await visibilityOf(anna, party)]).toEqual(["public", "public"]);
    await done(anna, "visibility", { changes: before });
    expect([await visibilityOf(anna, weeknights), await visibilityOf(anna, party)]).toEqual(["private", "household"]);
  });

  it("leaves out the ones that were so already", async () => {
    const { anna, weeknights, party } = await setup();
    const changes = [{ visibility: "household", collectionIds: [weeknights.id, party.id] }];
    expect(await done(anna, "visibility", { changes })).toEqual({ before: [{ visibility: "private", collectionIds: [weeknights.id] }] });
    expect(await done(anna, "visibility", { changes })).toEqual({ before: [] });
  });

  it("changes nothing when one is someone else's or gone", async () => {
    const { anna, weeknights, saved, shared, hidden } = await setup();
    const change = (id: string) => ({ changes: [{ visibility: "public", collectionIds: [weeknights.id, id] }] });
    await refused(anna, "visibility", change(saved.id), 403, "forbidden");
    await refused(anna, "visibility", change(shared.id), 403, "forbidden");
    await refused(anna, "visibility", change(hidden.id), 404, "collections_gone");
    await refused(anna, "visibility", change("never-there"), 404, "collections_gone");
    expect(await visibilityOf(anna, weeknights)).toBe("private");
  });

  it("shows savers the current name only once it is public again, and tells the household once", async () => {
    const { anna, ben, mia, party, saved } = await setup();
    await done(mia, "visibility", { changes: [{ visibility: "private", collectionIds: [saved.id] }] });
    await call(app, mia, `/collections/${saved.id}`, { method: "PATCH", body: { name: "Secret ramen" } });
    expect(await listOf(anna)).toContain("Ramen");
    await done(mia, "visibility", { changes: [{ visibility: "public", collectionIds: [saved.id] }] });
    expect(await listOf(anna)).toContain("Secret ramen");

    const events = listen(test.ctx, [userTopic(ben.id)]);
    await done(anna, "visibility", { changes: [{ visibility: "private", collectionIds: [party.id] }] });
    expect(events).toHaveLength(1);
    expect(await listOf(ben)).toEqual(["Grill"]);
  });
});

describe("deleting many collections", () => {
  it("deletes the own ones with their pictures, keeps the recipes, and only unsaves the others", async () => {
    const { anna, mia, weeknights, party, saved } = await setup();
    const soup = await createRecipe(app, anna, { title: "Soup" });
    await call(app, anna, `/collections/${party.id}/recipes/${soup.id}`, { method: "PUT" });
    await uploadPicture(app, anna, `/collections/${party.id}/cover`, await photoWithGps());
    const folder = join(test.ctx.config.storage.images_dir, "collections", party.id);
    expect(existsSync(folder)).toBe(true);

    expect(await done(anna, "delete", { collectionIds: [weeknights.id, party.id, saved.id] })).toEqual({ deleted: 2, unsaved: 1 });
    expect(await listOf(anna)).toEqual(["Grill"]);
    expect(existsSync(folder)).toBe(false);
    expect((await call(app, anna, `/recipes/${soup.id}`)).status).toBe(200);
    expect(await listOf(mia)).toEqual(["Ramen", "Secret"]);
  });

  it("removes saved ones that are gone or private by now", async () => {
    const { anna, mia, saved } = await setup();
    const other = await createCollection(mia, "Udon", "public");
    await call(app, anna, `/collections/${other.id}/save`, { method: "PUT" });
    await call(app, mia, `/collections/${saved.id}`, { method: "DELETE" });
    await call(app, mia, `/collections/${other.id}`, { method: "PATCH", body: { visibility: "private" } });
    const events = listen(test.ctx, [userTopic(anna.id)]);
    expect(await done(anna, "delete", { collectionIds: [saved.id, other.id] })).toEqual({ deleted: 0, unsaved: 2 });
    expect(events).toHaveLength(1);
    expect(await listOf(anna)).toEqual(["Grill", "Party", "Weeknights"]);
  });

  it("changes nothing when one is the household's or gone", async () => {
    const { anna, weeknights, saved, shared, hidden } = await setup();
    await refused(anna, "delete", { collectionIds: [weeknights.id, saved.id, shared.id] }, 403, "forbidden");
    await refused(anna, "delete", { collectionIds: [weeknights.id, saved.id, hidden.id] }, 404, "collections_gone");
    expect(await listOf(anna)).toEqual(["Grill", "Party", "Ramen", "Weeknights"]);
  });

  it("closes the reports on the deleted ones", async () => {
    const { anna, mia, saved } = await setup();
    expect((await call(app, anna, "/reports", { body: { targetType: "collection", targetId: saved.id, reason: "spam" } })).status).toBe(201);
    await done(mia, "delete", { collectionIds: [saved.id] });
    expect(test.ctx.db.select().from(reports).all().filter((report) => report.status === "open")).toEqual([]);
  });

  it("is done even when a picture cannot be removed", async () => {
    const { anna, weeknights } = await setup();
    spyOn(test.ctx.images, "removeCollectionImages").mockRejectedValue(new Error("disk"));
    expect(await done(anna, "delete", { collectionIds: [weeknights.id] })).toEqual({ deleted: 1, unsaved: 0 });
  });
});

it("needs an account and a list of collections", async () => {
  const { anna, weeknights } = await setup();
  await refused(undefined, "delete", { collectionIds: [weeknights.id] }, 401, "unauthorized");
  await refused(undefined, "visibility", { changes: [{ visibility: "public", collectionIds: [weeknights.id] }] }, 401, "unauthorized");
  await refused(anna, "delete", { collectionIds: [] }, 400, "validation_failed");
});

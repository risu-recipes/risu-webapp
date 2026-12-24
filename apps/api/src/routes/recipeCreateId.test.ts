import type { TestUser } from "../test/authHelpers";
import { exportJsonName } from "@risu/shared/export";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { recipes } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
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

const createId = "draft-1";
const create = (user: TestUser, body: Record<string, unknown> = {}) => call(app, user, "/recipes", { body: { title: "Soup", language: "en", createId, ...body } });
const stored = () => test.ctx.db.select().from(recipes).all();

async function users() {
  await createTestUser(test.ctx);
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

describe("creating a recipe with a create id", () => {
  it("answers a repeated try with the recipe that exists, and changes nothing", async () => {
    const { alice } = await users();
    const first = await create(alice);
    expect(first.status).toBe(201);
    const recipe = await jsonOf(first);
    const [before] = stored();

    const again = await create(alice, { title: "Stew", visibility: "public" });
    expect(again.status).toBe(200);
    expect(await jsonOf(again)).toEqual(recipe);
    expect(stored()).toEqual([before]);
  });

  it("makes one recipe of two tries at the same time", async () => {
    const { alice } = await users();
    const answers = await Promise.all([create(alice), create(alice), create(alice)]);
    expect(answers.map((answer) => answer.status).toSorted()).toEqual([200, 200, 201]);
    expect(new Set((await Promise.all(answers.map(jsonOf))).map((recipe) => recipe.id)).size).toBe(1);
    expect(stored()).toHaveLength(1);
  });

  it("is refused by the database when two recipes of one owner would have the same id", async () => {
    const { alice } = await users();
    await create(alice);
    const [row] = stored();
    expect(() => test.ctx.db.insert(recipes).values({ ...row, id: "second" }).run()).toThrow();
  });

  it("says nothing about the recipe of somebody else with the same id", async () => {
    const { alice, bob } = await users();
    await create(alice, { visibility: "public" });
    const theirs = await create(bob, { title: "Mine" });
    expect(theirs.status).toBe(201);
    expect(await jsonOf(theirs)).toMatchObject({ title: "Mine", owner: { id: bob.id } });
  });

  it("creates a new one once the first is deleted, and without an id always", async () => {
    const { alice } = await users();
    const { id } = await jsonOf(await create(alice));
    await call(app, alice, `/recipes/${id}`, { method: "DELETE" });
    expect((await create(alice)).status).toBe(201);
    await createRecipe(app, alice);
    await createRecipe(app, alice);
    expect(stored()).toHaveLength(3);
  });

  it("refuses an id that is none", async () => {
    const { alice } = await users();
    expect((await create(alice, { createId: "a b" })).status).toBe(400);
    expect((await create(alice, { createId: "x".repeat(65) })).status).toBe(400);
  });

  it("is not in the export", async () => {
    const { alice } = await users();
    await create(alice);
    const zip = await unzip(new Uint8Array(await (await call(app, alice, "/me/export")).arrayBuffer()));
    const text = new TextDecoder().decode(zip.get(exportJsonName));
    expect(text).toContain("Soup");
    expect(text).not.toContain(createId);
  });

  it("is in no answer, and is not changed by an update", async () => {
    const { alice, bob } = await users();
    const created = await jsonOf(await create(alice, { visibility: "public" }));
    const answers = [
      created,
      await jsonOf(await call(app, alice, `/recipes/${created.id}`)),
      await jsonOf(await call(app, bob, `/recipes/${created.id}`)),
      await jsonOf(await call(app, alice, "/recipes")),
      await jsonOf(await call(app, alice, "/library")),
      await jsonOf(await call(app, alice, `/recipes/${created.id}`, { method: "PUT", body: { title: "Stew", language: "en", createId: "other" } })),
    ];
    expect(JSON.stringify(answers)).not.toContain("createId");
    expect(JSON.stringify(answers)).not.toContain(createId);
    expect(stored()[0].createId).toBe(createId);
  });

  it("does not go to a copy, so a recipe can be copied more than once", async () => {
    const { alice } = await users();
    const { id } = await jsonOf(await create(alice));
    for (let count = 0; count < 2; count++) {
      expect((await call(app, alice, `/recipes/${id}/copy`, { method: "POST" })).status).toBe(201);
    }
    expect(stored().map((row) => row.createId)).toEqual([createId, null, null]);
  });

  it("does not stop an account from being deleted when the next owner's recipe has the same id", async () => {
    const { alice, bob } = await users();
    const carla = await createTestUser(test.ctx);
    createHousehold(test.ctx, [alice, bob]);
    await create(alice, { visibility: "household" });
    await create(bob, { visibility: "public" });
    await create(carla, { visibility: "public" });
    await deleteAccount(test.ctx, alice.id);
    await deleteAccount(test.ctx, bob.id);
    await deleteAccount(test.ctx, carla.id);
    // The household recipe went to Bob and then with him; both public ones are the deleted user's
    expect(stored().map((row) => row.createId)).toEqual([null, null]);
  });
});

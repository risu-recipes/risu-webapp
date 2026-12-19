import type { LiveEvent } from "@risu/shared/live";
import { instanceTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdMembers, households, recipes, userRecipeLabels } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { updateSettings } from "../lib/instance/settings";
import { canLabel } from "../lib/recipes/permissions";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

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
type Lbl = { id: string; text: string; color: string; icon: string };

/** The first user of a fresh instance is the admin */
async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  const bob = await createTestUser(test.ctx);
  return { admin, alice, bob };
}

const adminPath = "/api/v1/admin/labels";
const create = (user: TestUser | undefined, payload: unknown) => request(app, adminPath, { method: "POST", body: payload, cookie: user?.cookie });
const patch = (user: TestUser | undefined, id: string, payload: unknown) => request(app, `${adminPath}/${id}`, { method: "PATCH", body: payload, cookie: user?.cookie });
const remove = (user: TestUser | undefined, id: string) => request(app, `${adminPath}/${id}`, { method: "DELETE", cookie: user?.cookie });
const listLabels = async (user?: TestUser) => (await jsonOf(await request(app, "/api/v1/labels", { cookie: user?.cookie }))) as Lbl[];
const label = (text = "Favourite") => ({ text, color: "coral", icon: "heart" });

async function createRecipe(user: TestUser, overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "Soup", language: "en", ...overrides }, cookie: user.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const putLabels = (user: TestUser | undefined, recipeId: string, labelIds: string[]) =>
  request(app, `/api/v1/recipes/${recipeId}/labels`, { method: "PUT", body: { labelIds }, cookie: user?.cookie });
const getRecipe = async (user: TestUser | undefined, id: string) => jsonOf(await request(app, `/api/v1/recipes/${id}`, { cookie: user?.cookie }));

function household(members: TestUser[]) {
  test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: members[0].id, timezone: "UTC" }).run();
  test.ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: "h", userId: member.id }))).run();
}

describe("admin permissions", () => {
  it("answer 401 to visitors, 403 to users and banned admins, on every admin route", async () => {
    const { admin, alice } = await setup();
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    const [first] = await listLabels(admin);
    const calls = (user?: TestUser) => [create(user, label()), patch(user, first.id, { text: "X" }), remove(user, first.id)];
    for (const response of await Promise.all(calls())) {
      expect(response.status).toBe(401);
    }
    for (const response of await Promise.all(calls(alice))) {
      expect(response.status).toBe(403);
    }
    for (const response of await Promise.all(calls(banned))) {
      expect(response.status).toBe(403);
    }
    expect(await listLabels(admin)).toHaveLength(4);
  });
});

describe("GET /api/v1/labels", () => {
  it("lists the default labels by text for users", async () => {
    const { alice } = await setup();
    expect((await listLabels(alice)).map((item) => item.text)).toEqual(["Needs work", "New", "To try", "Verified"]);
  });

  it("is closed to visitors, and open while public content is on", async () => {
    await setup();
    expect((await request(app, "/api/v1/labels")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect((await request(app, "/api/v1/labels")).status).toBe(200);
  });

  it("answers 403 to banned users", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await request(app, "/api/v1/labels", { cookie: banned.cookie })).status).toBe(403);
  });
});

describe("managing labels", () => {
  it("adds labels with the text trimmed", async () => {
    const { admin } = await setup();
    const response = await create(admin, label("  Quick "));
    expect(response.status).toBe(201);
    const created = (await jsonOf(response)) as Lbl;
    expect(created).toEqual({ id: expect.any(String), text: "Quick", color: "coral", icon: "heart" });
    expect((await listLabels(admin)).map((item) => item.id)).toContain(created.id);
  });

  it("lists the labels by text, whatever the case, and follows a rename", async () => {
    const { admin } = await setup();
    await create(admin, label("apple"));
    await create(admin, label("Zucchini"));
    await create(admin, label("banana"));
    expect((await listLabels(admin)).map((item) => item.text)).toEqual(["apple", "banana", "Needs work", "New", "To try", "Verified", "Zucchini"]);
    const zucchini = (await listLabels(admin)).at(-1)!;
    await patch(admin, zucchini.id, { text: "Aubergine" });
    expect((await listLabels(admin)).map((item) => item.text).slice(0, 2)).toEqual(["apple", "Aubergine"]);
  });

  it("validates the input", async () => {
    const { admin } = await setup();
    for (const payload of [{}, { ...label(), text: " " }, { ...label(), text: "a".repeat(31) }, { ...label(), color: "#fff" }, { ...label(), icon: "rocket" }, { text: "A", color: "coral" }]) {
      expect((await create(admin, payload)).status).toBe(400);
    }
    expect((await create(admin, label("a".repeat(30)))).status).toBe(201);
  });

  it("updates only the fields sent", async () => {
    const { admin } = await setup();
    const [first] = await listLabels(admin);
    expect(await jsonOf(await patch(admin, first.id, { text: "Fresh" }))).toEqual({ ...first, text: "Fresh" });
    expect((await patch(admin, first.id, { icon: "pot" })).status).toBe(400);
    expect((await patch(admin, first.id, {})).status).toBe(400);
  });

  it("answers 404 for an unknown label", async () => {
    const { admin } = await setup();
    expect((await patch(admin, "nope", { text: "X" })).status).toBe(404);
    expect((await remove(admin, "nope")).status).toBe(404);
  });

  it("deletes a label and takes it off every recipe", async () => {
    const { admin, alice, bob } = await setup();
    const [first, second] = await listLabels(admin);
    const mine = await createRecipe(alice);
    const theirs = await createRecipe(bob);
    await putLabels(alice, mine.id, [first.id, second.id]);
    await putLabels(bob, theirs.id, [first.id]);
    expect((await remove(admin, first.id)).status).toBe(204);
    expect((await getRecipe(alice, mine.id)).labelIds).toEqual([second.id]);
    expect((await getRecipe(bob, theirs.id)).labelIds).toEqual([]);
  });
});

describe("ordering", () => {
  it("is gone: labels have no order the admin sets", async () => {
    const { admin } = await setup();
    const ids = (await listLabels(admin)).map((item) => item.id);
    expect((await request(app, `${adminPath}/order`, { method: "PUT", body: { ids: ids.reverse() }, cookie: admin.cookie })).status).toBe(404);
  });
});

describe("labelling recipes", () => {
  it("replaces the viewer's labels on their own recipe and returns the recipe", async () => {
    const { alice } = await setup();
    const [first, second] = await listLabels(alice);
    const { id } = await createRecipe(alice);
    const response = await putLabels(alice, id, [first.id, second.id]);
    expect(response.status).toBe(200);
    expect(((await jsonOf(response)).labelIds as string[]).sort()).toEqual([first.id, second.id].sort());
    expect(((await getRecipe(alice, id)).labelIds as string[]).sort()).toEqual([first.id, second.id].sort());
    await putLabels(alice, id, [second.id]);
    expect((await getRecipe(alice, id)).labelIds).toEqual([second.id]);
  });

  it("rejects unknown label ids and keeps what was there", async () => {
    const { alice } = await setup();
    const [first] = await listLabels(alice);
    const { id } = await createRecipe(alice);
    await putLabels(alice, id, [first.id]);
    const response = await putLabels(alice, id, ["nope"]);
    expect(response.status).toBe(400);
    expect(await jsonOf(response)).toMatchObject({ error: "validation_failed", issues: [{ path: ["labelIds", 0] }] });
    expect((await getRecipe(alice, id)).labelIds).toEqual([first.id]);
    expect((await request(app, `/api/v1/recipes/${id}/labels`, { method: "PUT", body: {}, cookie: alice.cookie })).status).toBe(400);
  });

  it("is a recipe owner's right only: others get 403 on what they read, 404 on the rest", async () => {
    const { alice, bob } = await setup();
    const [first] = await listLabels(alice);
    const publicRecipe = await createRecipe(alice, { visibility: "public" });
    const privateRecipe = await createRecipe(alice);
    expect((await putLabels(bob, publicRecipe.id, [first.id])).status).toBe(403);
    expect((await putLabels(bob, privateRecipe.id, [first.id])).status).toBe(404);
    expect((await putLabels(undefined, publicRecipe.id, [first.id])).status).toBe(401);
    expect((await putLabels(alice, "nope", [first.id])).status).toBe(404);
    expect(test.ctx.db.select().from(userRecipeLabels).all()).toHaveLength(0);
  });

  it("answers 403 to a banned user", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await putLabels(banned, "x", [])).status).toBe(403);
  });

  it("canLabel: their own recipes, saved ones and household ones", () => {
    expect(canLabel({ id: "a" }, { ownerId: "a", visibility: "private" })).toBe(true);
    expect(canLabel({ id: "b" }, { ownerId: "a", visibility: "public" })).toBe(false);
    expect(canLabel({ id: "b" }, { ownerId: "a", visibility: "public" }, true)).toBe(true);
    expect(canLabel({ id: "b" }, { ownerId: "a", visibility: "household" })).toBe(true);
    expect(canLabel(null, { ownerId: "a", visibility: "public" })).toBe(false);
    expect(canLabel(null, { ownerId: "a", visibility: "household" })).toBe(false);
  });

  it("lets household members label each other's household recipes, but nobody else", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    household([alice, bob]);
    const [first] = await listLabels(alice);
    const shared = await createRecipe(alice, { visibility: "household" });
    const secret = await createRecipe(alice, { visibility: "private" });
    expect((await putLabels(bob, shared.id, [first.id])).status).toBe(200);
    expect((await getRecipe(bob, shared.id)).labelIds).toEqual([first.id]);
    // Personal: the owner does not see Bob's label
    expect((await getRecipe(alice, shared.id)).labelIds).toEqual([]);
    // Someone outside the household cannot read it, so it is a 404 and not a hint that it exists
    expect((await putLabels(carol, shared.id, [first.id])).status).toBe(404);
    expect((await putLabels(bob, secret.id, [first.id])).status).toBe(404);
    // Bob's label is found in his household list, and only his
    const ids = async (user: TestUser) => ((await jsonOf(await request(app, `/api/v1/recipes?scope=household&label=${first.id}`, { cookie: user.cookie }))).items as { id: string }[]).map((item) => item.id);
    expect(await ids(bob)).toEqual([shared.id]);
    expect(await ids(alice)).toEqual([]);
    // Once Bob leaves the household the recipe is closed to him again
    test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, bob.id)).run();
    expect((await putLabels(bob, shared.id, [])).status).toBe(404);
  });
});

describe("privacy of labels", () => {
  it("shows a user only their own labels, also on household and public recipes", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    updateSettings(test.ctx, { publicContent: true });
    const [first, second] = await listLabels(alice);
    const shared = await createRecipe(alice, { visibility: "household" });
    const pub = await createRecipe(alice, { visibility: "public" });
    for (const { id } of [shared, pub]) {
      await putLabels(alice, id, [first.id]);
    }
    // Bob has no right to label Alice's recipes, so put one in directly to prove it would stay hidden
    test.ctx.db.insert(userRecipeLabels).values({ userId: bob.id, recipeId: shared.id, labelId: second.id }).run();

    for (const { id } of [shared, pub]) {
      expect((await getRecipe(alice, id)).labelIds).toEqual([first.id]);
    }
    expect((await getRecipe(bob, shared.id)).labelIds).toEqual([second.id]);
    expect((await getRecipe(bob, pub.id)).labelIds).toEqual([]);
    expect((await getRecipe(undefined, pub.id)).labelIds).toEqual([]);

    const bobsList = await jsonOf(await request(app, "/api/v1/recipes?scope=household", { cookie: bob.cookie }));
    expect(Object.fromEntries(bobsList.items.map((item: { id: string; labelIds: string[] }) => [item.id, item.labelIds]))).toEqual({ [shared.id]: [second.id], [pub.id]: [] });
    const visitorList = await jsonOf(await request(app, "/api/v1/recipes?scope=public"));
    expect(visitorList.items.map((item: { labelIds: string[] }) => item.labelIds)).toEqual([[]]);
  });

  it("filters the list by the viewer's own label", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    updateSettings(test.ctx, { publicContent: true });
    const [first, second] = await listLabels(alice);
    const labelled = await createRecipe(alice, { visibility: "household" });
    const other = await createRecipe(alice, { visibility: "household" });
    await putLabels(alice, labelled.id, [first.id]);
    await putLabels(alice, other.id, [second.id]);
    const ids = async (user: TestUser | undefined, query: string) => ((await jsonOf(await request(app, `/api/v1/recipes${query}`, { cookie: user?.cookie }))).items as { id: string }[]).map((item) => item.id);
    expect(await ids(alice, `?label=${first.id}`)).toEqual([labelled.id]);
    expect(await ids(alice, `?label=${first.id}&category=nope`)).toEqual([]);
    // Alice's label never selects anything for Bob
    expect(await ids(bob, `?scope=household&label=${first.id}`)).toEqual([]);
    expect(await ids(undefined, `?scope=public&label=${first.id}`)).toEqual([]);
  });

  it("is not changed by the owner updating the recipe", async () => {
    const { alice } = await setup();
    const [first] = await listLabels(alice);
    const { id } = await createRecipe(alice);
    await putLabels(alice, id, [first.id]);
    await request(app, `/api/v1/recipes/${id}`, { method: "PUT", body: { title: "Changed", language: "en" }, cookie: alice.cookie });
    expect((await getRecipe(alice, id)).labelIds).toEqual([first.id]);
  });
});

describe("account deletion", () => {
  it("removes the user's label assignments and leaves other users' alone", async () => {
    const { alice, bob } = await setup();
    const [first] = await listLabels(alice);
    const pub = await createRecipe(alice, { visibility: "public" });
    const mine = await createRecipe(bob);
    await putLabels(alice, pub.id, [first.id]);
    await putLabels(bob, mine.id, [first.id]);
    await deleteAccount(test.ctx, alice.id);
    const rows = test.ctx.db.select().from(userRecipeLabels).all();
    expect(rows).toEqual([{ userId: bob.id, recipeId: mine.id, labelId: first.id }]);
    expect(test.ctx.db.select().from(recipes).all().map((row) => row.id)).toContain(pub.id);
  });
});

describe("live updates", () => {
  it("tell every open app about label changes", async () => {
    const { admin } = await setup();
    const events: LiveEvent[] = [];
    test.ctx.live.hub.subscribe([instanceTopic], { onEvent: (event) => events.push(event), onClose: () => {} });
    const added = await jsonOf(await create(admin, label()));
    await patch(admin, added.id, { text: "Changed" });
    await remove(admin, added.id);
    expect(events.map((event) => event.payload)).toEqual(Array.from({ length: 3 }, () => ({ resource: "labels" })));
    await create(admin, { text: "" });
    expect(events).toHaveLength(3);
  });

  it("tell only the user's own devices about their labelling", async () => {
    const { alice, bob } = await setup();
    const [first] = await listLabels(alice);
    const { id } = await createRecipe(alice);
    const mine: LiveEvent[] = [];
    const theirs: LiveEvent[] = [];
    test.ctx.live.hub.subscribe([userTopic(alice.id)], { onEvent: (event) => mine.push(event), onClose: () => {} });
    test.ctx.live.hub.subscribe([userTopic(bob.id), instanceTopic], { onEvent: (event) => theirs.push(event), onClose: () => {} });
    await putLabels(alice, id, [first.id]);
    expect(mine.map((event) => event.payload)).toEqual([{ resource: "recipe", id }]);
    expect(theirs).toHaveLength(0);
  });
});

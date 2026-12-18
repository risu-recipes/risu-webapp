import type { LiveEvent } from "@risu/shared/live";
import type { CookedEvent } from "@risu/shared/recipe";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { cookedEvents, householdMembers, households } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { updateSettings } from "../lib/instance/settings";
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

async function setup() {
  await createTestUser(test.ctx, { role: "admin" });
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

async function createRecipe(user: TestUser, overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title: "Soup", language: "en", ...overrides }, cookie: user.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const cook = (user: TestUser | undefined, recipeId: string, body?: unknown) => request(app, `/api/v1/recipes/${recipeId}/cooked`, { method: "POST", body: body ?? {}, cookie: user?.cookie });
const history = async (user: TestUser, recipeId: string) => ((await jsonOf(await request(app, `/api/v1/recipes/${recipeId}/cooked`, { cookie: user.cookie }))).items as CookedEvent[]);
const lastCooked = async (user: TestUser | undefined, recipeId: string) => (await jsonOf(await request(app, `/api/v1/recipes/${recipeId}`, { cookie: user?.cookie }))).lastCookedAt as string | null;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function household(members: TestUser[]) {
  test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: members[0].id, timezone: "UTC" }).run();
  test.ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: "h", userId: member.id }))).run();
}

describe("POST /recipes/:id/cooked", () => {
  it("answers 401 to visitors", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice, { visibility: "public" });
    expect((await cook(undefined, recipe.id)).status).toBe(401);
  });

  it("logs now by default and shows as lastCookedAt", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    expect(await lastCooked(alice, recipe.id)).toBeNull();
    const response = await cook(alice, recipe.id);
    expect(response.status).toBe(201);
    const event = (await jsonOf(response)) as CookedEvent;
    expect(event).toMatchObject({ recipeId: recipe.id, userId: alice.id, username: alice.username, own: true });
    expect(Math.abs(Date.parse(event.cookedAt) - Date.now())).toBeLessThan(5000);
    expect(await lastCooked(alice, recipe.id)).toBe(event.cookedAt);
  });

  it("logs a past day, and lastCookedAt is the latest one", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const older = daysAgo(10);
    const newer = daysAgo(3);
    await cook(alice, recipe.id, { cookedAt: newer });
    await cook(alice, recipe.id, { cookedAt: older });
    expect(await lastCooked(alice, recipe.id)).toBe(newer);
    expect((await history(alice, recipe.id)).map((event) => event.cookedAt)).toEqual([newer, older]);
  });

  it("rejects the future and malformed dates", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    expect((await cook(alice, recipe.id, { cookedAt: new Date(Date.now() + 3_600_000).toISOString() })).status).toBe(400);
    expect((await cook(alice, recipe.id, { cookedAt: "yesterday" })).status).toBe(400);
    expect(await history(alice, recipe.id)).toEqual([]);
  });

  it("answers 404 for a recipe the user cannot read", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice);
    expect((await cook(bob, recipe.id)).status).toBe(404);
    expect((await cook(bob, "nope")).status).toBe(404);
    expect((await request(app, `/api/v1/recipes/${recipe.id}/cooked`, { cookie: bob.cookie })).status).toBe(404);
  });

  it("works on someone else's public recipe, for the cook only", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice, { visibility: "public" });
    expect((await cook(bob, recipe.id)).status).toBe(201);
    expect(await lastCooked(bob, recipe.id)).not.toBeNull();
    expect(await lastCooked(alice, recipe.id)).toBeNull();
    updateSettings(test.ctx, { publicContent: true });
    expect(await lastCooked(undefined, recipe.id)).toBeNull();
  });
});

describe("history and delete", () => {
  it("deletes an own entry", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const first = (await jsonOf(await cook(alice, recipe.id, { cookedAt: daysAgo(5) }))) as CookedEvent;
    await cook(alice, recipe.id, { cookedAt: daysAgo(1) });
    const response = await request(app, `/api/v1/recipes/${recipe.id}/cooked/${first.id}`, { method: "DELETE", cookie: alice.cookie });
    expect(response.status).toBe(204);
    expect(await history(alice, recipe.id)).toHaveLength(1);
  });

  it("does not delete another user's entry: 404 for strangers, 403 for household members", async () => {
    const { alice, bob } = await setup();
    const carol = await createTestUser(test.ctx);
    household([alice, bob]);
    const recipe = await createRecipe(alice, { visibility: "household" });
    const event = (await jsonOf(await cook(alice, recipe.id))) as CookedEvent;
    const del = (user: TestUser) => request(app, `/api/v1/recipes/${recipe.id}/cooked/${event.id}`, { method: "DELETE", cookie: user.cookie });
    expect((await del(bob)).status).toBe(403);
    const publicRecipe = await createRecipe(alice, { visibility: "public" });
    const other = (await jsonOf(await cook(alice, publicRecipe.id))) as CookedEvent;
    expect((await request(app, `/api/v1/recipes/${publicRecipe.id}/cooked/${other.id}`, { method: "DELETE", cookie: carol.cookie })).status).toBe(404);
    expect((await request(app, `/api/v1/recipes/${recipe.id}/cooked/missing`, { method: "DELETE", cookie: alice.cookie })).status).toBe(404);
    expect(test.ctx.db.select().from(cookedEvents).all()).toHaveLength(2);
  });

  it("does not delete an entry through another recipe's path", async () => {
    const { alice } = await setup();
    const one = await createRecipe(alice);
    const two = await createRecipe(alice);
    const event = (await jsonOf(await cook(alice, one.id))) as CookedEvent;
    expect((await request(app, `/api/v1/recipes/${two.id}/cooked/${event.id}`, { method: "DELETE", cookie: alice.cookie })).status).toBe(404);
  });

  it("shows household members' entries with who, marked as not own", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const recipe = await createRecipe(alice, { visibility: "household" });
    await cook(alice, recipe.id, { cookedAt: daysAgo(2) });
    await cook(bob, recipe.id, { cookedAt: daysAgo(1) });
    const items = await history(alice, recipe.id);
    expect(items.map((event) => [event.userId, event.own])).toEqual([[bob.id, false], [alice.id, true]]);
    expect(items[0].userName).toBe(bob.email.split("@")[0]);
    expect(items.map((event) => event.username)).toEqual([bob.username, alice.username]);
    expect((await history(bob, recipe.id)).map((event) => event.own)).toEqual([true, false]);
  });
});

describe("lastCookedAt and sorting", () => {
  it("uses the household's latest on every recipe of a page, batched", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const one = await createRecipe(alice, { visibility: "household", title: "One" });
    const two = await createRecipe(alice, { visibility: "household", title: "Two" });
    await createRecipe(alice, { visibility: "household", title: "Three" });
    await cook(alice, one.id, { cookedAt: daysAgo(9) });
    const bobsDay = daysAgo(2);
    await cook(bob, one.id, { cookedAt: bobsDay });
    await cook(alice, two.id, { cookedAt: daysAgo(4) });
    const list = await jsonOf(await request(app, "/api/v1/recipes?scope=household", { cookie: bob.cookie }));
    const byTitle = Object.fromEntries(list.items.map((item: { title: string; lastCookedAt: string | null }) => [item.title, item.lastCookedAt]));
    expect(byTitle).toEqual({ One: bobsDay, Two: expect.any(String), Three: null });
  });

  it("does not count entries of people outside the household or after leaving", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice, { visibility: "public" });
    await cook(bob, recipe.id);
    expect(await lastCooked(alice, recipe.id)).toBeNull();
    household([alice, bob]);
    expect(await lastCooked(alice, recipe.id)).not.toBeNull();
    test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, bob.id)).run();
    expect(await lastCooked(alice, recipe.id)).toBeNull();
  });

  it("sorts notCookedRecently: never cooked first, then the oldest", async () => {
    const { alice } = await setup();
    const a = await createRecipe(alice, { title: "A recent" });
    const b = await createRecipe(alice, { title: "B old" });
    await createRecipe(alice, { title: "C never" });
    await createRecipe(alice, { title: "D never" });
    await cook(alice, a.id, { cookedAt: daysAgo(1) });
    await cook(alice, b.id, { cookedAt: daysAgo(30) });
    const list = await jsonOf(await request(app, "/api/v1/recipes?sort=notCookedRecently", { cookie: alice.cookie }));
    expect(list.items.map((item: { title: string }) => item.title)).toEqual(["C never", "D never", "B old", "A recent"]);
  });

  it("sorts public lists for visitors without a history", async () => {
    const { alice } = await setup();
    await createRecipe(alice, { title: "B", visibility: "public" });
    await createRecipe(alice, { title: "A", visibility: "public" });
    updateSettings(test.ctx, { publicContent: true });
    const response = await request(app, "/api/v1/recipes?scope=public&sort=notCookedRecently");
    expect((await jsonOf(response)).items.map((item: { title: string }) => item.title)).toEqual(["A", "B"]);
  });
});

describe("live events", () => {
  function listen(topics: string[]) {
    const events: LiveEvent[] = [];
    test.ctx.live.hub.subscribe(topics, { onEvent: (event) => events.push(event), onClose: () => {} });
    return events;
  }

  it("tells the user's devices after cooking and deleting", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice);
    const mine = listen([userTopic(alice.id)]);
    const theirs = listen([userTopic(bob.id)]);
    const event = (await jsonOf(await cook(alice, recipe.id))) as CookedEvent;
    await request(app, `/api/v1/recipes/${recipe.id}/cooked/${event.id}`, { method: "DELETE", cookie: alice.cookie });
    expect(mine.map((item) => [item.type, item.payload])).toEqual([["changed", { resource: "recipe", id: recipe.id }], ["changed", { resource: "recipe", id: recipe.id }]]);
    expect(theirs).toEqual([]);
  });

  it("also tells the household", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const recipe = await createRecipe(alice, { visibility: "household" });
    const shared = listen([householdTopic("h")]);
    await cook(bob, recipe.id);
    expect(shared.map((item) => item.payload)).toEqual([{ resource: "recipe", id: recipe.id }]);
  });

  it("stays quiet when nothing is logged", async () => {
    const { alice } = await setup();
    const recipe = await createRecipe(alice);
    const mine = listen([userTopic(alice.id)]);
    await cook(alice, recipe.id, { cookedAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(mine).toEqual([]);
  });
});

describe("removal", () => {
  it("goes with the recipe and with the account", async () => {
    const { alice, bob } = await setup();
    const recipe = await createRecipe(alice, { visibility: "public" });
    await cook(alice, recipe.id);
    await cook(bob, recipe.id);
    await deleteAccount(test.ctx, bob.id);
    expect(test.ctx.db.select().from(cookedEvents).all().map((row) => row.userId)).toEqual([alice.id]);
    await request(app, `/api/v1/recipes/${recipe.id}`, { method: "DELETE", cookie: alice.cookie });
    expect(test.ctx.db.select().from(cookedEvents).all()).toEqual([]);
  });

  it("keeps a snapshot of the household", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const recipe = await createRecipe(alice, { visibility: "household" });
    await cook(alice, recipe.id);
    expect(test.ctx.db.select().from(cookedEvents).get()?.householdId).toBe("h");
  });
});

import type { CookingHistory } from "@risu/shared/recipe";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { householdMembers, households } from "../db/schema";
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

async function createRecipe(user: TestUser, title: string, visibility = "private") {
  const response = await request(app, "/api/v1/recipes", { method: "POST", body: { title, language: "en", visibility }, cookie: user.cookie });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

const cook = (user: TestUser, recipeId: string, cookedAt: string) => request(app, `/api/v1/recipes/${recipeId}/cooked`, { method: "POST", body: { cookedAt }, cookie: user.cookie });
const december = { from: "2026-12-01T00:00:00Z", to: "2027-01-01T00:00:00Z" };

async function history(user: TestUser | undefined, query: Record<string, string> = {}) {
  const params = new URLSearchParams({ ...december, ...query });
  const response = await request(app, `/api/v1/cooked?${params}`, { cookie: user?.cookie });
  return { status: response.status, body: (await jsonOf(response)) as CookingHistory };
}

function household(members: TestUser[]) {
  test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: members[0].id, timezone: "UTC" }).run();
  test.ctx.db.insert(householdMembers).values(members.map((member) => ({ householdId: "h", userId: member.id }))).run();
}

describe("GET /cooked", () => {
  it("answers 401 to visitors", async () => {
    expect((await history(undefined)).status).toBe(401);
  });

  it("lists the viewer's entries, latest first, with recipe and totals", async () => {
    const { alice } = await setup();
    const soup = await createRecipe(alice, "Soup");
    const stew = await createRecipe(alice, "Stew");
    await cook(alice, soup.id, "2026-12-02T18:00:00Z");
    await cook(alice, stew.id, "2026-12-05T18:00:00Z");
    await cook(alice, soup.id, "2026-12-09T18:00:00Z");
    const { status, body } = await history(alice);
    expect(status).toBe(200);
    expect(body.scope).toBe("me");
    expect(body.items.map((item) => [item.recipe.title, item.cookedAt])).toEqual([
      ["Soup", "2026-12-09T18:00:00.000Z"],
      ["Stew", "2026-12-05T18:00:00.000Z"],
      ["Soup", "2026-12-02T18:00:00.000Z"],
    ]);
    expect(body.items[0]).toMatchObject({ cook: { userId: alice.id, own: true }, recipe: { id: soup.id, owner: { id: alice.id } } });
    expect(body.totals).toEqual({ meals: 3, recipes: 2 });
  });

  it("takes the start and not the end, so months do not overlap", async () => {
    const { alice } = await setup();
    const soup = await createRecipe(alice, "Soup");
    await cook(alice, soup.id, "2026-11-30T23:59:59Z");
    await cook(alice, soup.id, "2026-12-01T00:00:00Z");
    await cook(alice, soup.id, "2026-12-15T10:00:00Z");
    expect((await history(alice)).body.items.map((item) => item.cookedAt)).toEqual(["2026-12-15T10:00:00.000Z", "2026-12-01T00:00:00.000Z"]);
    expect((await history(alice, { from: "2026-11-01T00:00:00Z", to: "2026-12-01T00:00:00Z" })).body.items).toHaveLength(1);
  });

  it("follows the client's time zone offset", async () => {
    const { alice } = await setup();
    const soup = await createRecipe(alice, "Soup");
    await cook(alice, soup.id, "2026-11-30T23:30:00Z");
    expect((await history(alice)).body.items).toHaveLength(0);
    expect((await history(alice, { from: "2026-12-01T00:00:00+01:00", to: "2027-01-01T00:00:00+01:00" })).body.items).toHaveLength(1);
    expect((await history(alice, { from: "2026-12-01T00:00:00-05:00", to: "2027-01-01T00:00:00-05:00" })).body.items).toHaveLength(0);
  });

  it("shows only the viewer's own entries in me, and household members' in household", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const shared = await createRecipe(bob, "Bob's pasta", "household");
    const mine = await createRecipe(alice, "Alice's soup", "household");
    await cook(alice, mine.id, "2026-12-03T12:00:00Z");
    await cook(bob, shared.id, "2026-12-04T12:00:00Z");
    expect((await history(alice)).body.items.map((item) => item.recipe.title)).toEqual(["Alice's soup"]);
    const { body } = await history(alice, { scope: "household" });
    expect(body.scope).toBe("household");
    expect(body.items.map((item) => [item.recipe.title, item.cook.userId === bob.id ? "bob" : "alice", item.cook.own])).toEqual([
      ["Bob's pasta", "bob", false],
      ["Alice's soup", "alice", true],
    ]);
    expect(body.totals).toEqual({ meals: 2, recipes: 2 });
  });

  it("household scope is just the viewer without a household, and leaves out people who left", async () => {
    const { alice, bob } = await setup();
    const publicRecipe = await createRecipe(bob, "Bob's public", "public");
    await cook(bob, publicRecipe.id, "2026-12-04T12:00:00Z");
    expect((await history(alice, { scope: "household" })).body.items).toEqual([]);
    household([alice, bob]);
    expect((await history(alice, { scope: "household" })).body.items).toHaveLength(1);
    test.ctx.db.delete(householdMembers).run();
    expect((await history(alice, { scope: "household" })).body.items).toEqual([]);
  });

  it("never shows the title of a recipe the viewer cannot read", async () => {
    const { alice, bob } = await setup();
    household([alice, bob]);
    const secret = await createRecipe(bob, "Secret sauce");
    const open = await createRecipe(bob, "Open sauce", "public");
    await cook(bob, secret.id, "2026-12-04T12:00:00Z");
    await cook(bob, open.id, "2026-12-05T12:00:00Z");
    const { body } = await history(alice, { scope: "household" });
    expect(body.items.map((item) => item.recipe.title)).toEqual(["Open sauce"]);
    expect(body.totals).toEqual({ meals: 1, recipes: 1 });
    expect(JSON.stringify(body)).not.toContain("Secret");
  });

  it("does not show other people's entries to strangers", async () => {
    const { alice, bob } = await setup();
    const open = await createRecipe(bob, "Open sauce", "public");
    await cook(bob, open.id, "2026-12-05T12:00:00Z");
    expect((await history(alice)).body.items).toEqual([]);
    expect((await history(alice, { scope: "household" })).body.items).toEqual([]);
  });

  it("rejects a bad range or scope", async () => {
    const { alice } = await setup();
    expect((await history(alice, { from: "2026-12-05T00:00:00Z", to: "2026-12-01T00:00:00Z" })).status).toBe(400);
    expect((await history(alice, { from: "2026-01-01T00:00:00Z", to: "2026-12-01T00:00:00Z" })).status).toBe(400);
    expect((await history(alice, { from: "yesterday" })).status).toBe(400);
    expect((await history(alice, { scope: "everyone" })).status).toBe(400);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { call } from "../test/apiHelpers";
import { createTestUser, jsonOf, request, requestWithKey, testPassword } from "../test/authHelpers";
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

const body = { formula: "male", birthYear: 1990, heightCm: 180, weightKg: 78.5, activity: "light", goalPercent: 0 };
const put = (user: { cookie: string } | undefined, value: unknown) => call(app, user, "/me/nutrition-profile", { method: "PUT", body: value });
const get = async (user: { cookie: string }) => (await jsonOf(await call(app, user, "/me/nutrition-profile"))).profile;

/** The first user of a fresh instance is the admin */
async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  return { admin, alice };
}

describe("/api/v1/me/nutrition-profile", () => {
  it("answers 401 to visitors", async () => {
    expect((await call(app, undefined, "/me/nutrition-profile")).status).toBe(401);
    expect((await put(undefined, body)).status).toBe(401);
    expect((await call(app, undefined, "/me/nutrition-profile", { method: "DELETE" })).status).toBe(401);
  });

  it("is null until set, then returns what was saved", async () => {
    const { alice } = await setup();
    expect(await get(alice)).toBeNull();
    const response = await put(alice, body);
    expect(response.status).toBe(200);
    const saved = (await jsonOf(response)).profile;
    expect(saved).toEqual({ ...body, ownKcal: null, updatedAt: expect.any(String) });
    expect(await get(alice)).toEqual(saved);
  });

  it("replaces the whole profile: an own number clears the fields left out", async () => {
    const { alice } = await setup();
    await put(alice, body);
    expect((await put(alice, { ownKcal: 2100, weightKg: 70 })).status).toBe(200);
    expect(await get(alice)).toEqual({ formula: null, birthYear: null, heightCm: null, weightKg: 70, activity: null, goalPercent: null, ownKcal: 2100, updatedAt: expect.any(String) });
  });

  it("refuses missing fields, children and values out of range, and keeps the old profile", async () => {
    const { alice } = await setup();
    await put(alice, body);
    const thisYear = new Date().getFullYear();
    for (const value of [
      { ...body, goalPercent: undefined },
      { ...body, goalPercent: 30 },
      { ...body, goalPercent: -15 },
      { ...body, goal: "keep" },
      { ...body, birthYear: thisYear - 10 },
      { ...body, heightCm: 260 },
      { ...body, weightKg: 20 },
      { ...body, ownKcal: 500 },
      { ...body, activity: "couch" },
      { ...body, role: "admin" },
      {},
    ]) {
      expect((await put(alice, value)).status).toBe(400);
    }
    expect(await get(alice)).toMatchObject(body);
  });

  it("saves each step of the goal, and no goal with an own number", async () => {
    const { alice } = await setup();
    for (const goalPercent of [-20, -10, 10, 20]) {
      expect((await jsonOf(await put(alice, { ...body, goalPercent }))).profile).toMatchObject({ goalPercent });
    }
    // The own number counts as it is: a goal sent with it is not kept
    expect((await jsonOf(await put(alice, { ownKcal: 1900, goalPercent: -20 }))).profile).toMatchObject({ ownKcal: 1900, goalPercent: null });
    expect(await get(alice)).toMatchObject({ ownKcal: 1900, goalPercent: null });
  });

  it("removes the profile", async () => {
    const { alice } = await setup();
    await put(alice, body);
    expect((await call(app, alice, "/me/nutrition-profile", { method: "DELETE" })).status).toBe(204);
    expect(await get(alice)).toBeNull();
    // Removing nothing is fine too
    expect((await call(app, alice, "/me/nutrition-profile", { method: "DELETE" })).status).toBe(204);
  });

  it("belongs to one person: others, admins included, see only their own", async () => {
    const { admin, alice } = await setup();
    await put(alice, body);
    expect(await get(admin)).toBeNull();
    await put(admin, { ownKcal: 1900 });
    expect(await get(alice)).toMatchObject({ ownKcal: null, weightKg: 78.5 });
    await call(app, admin, "/me/nutrition-profile", { method: "DELETE" });
    expect(await get(alice)).toMatchObject(body);
  });

  it("is never part of the account, the public profile or the admin's view of the person", async () => {
    const { admin, alice } = await setup();
    await put(alice, body);
    const answers = [
      await call(app, alice, "/me"),
      await call(app, admin, `/users/by-username/${alice.username}/profile`),
      await call(app, admin, `/admin/users/${alice.id}`),
      await call(app, admin, "/admin/users"),
    ];
    for (const answer of answers) {
      expect(answer.status).toBe(200);
      const text = JSON.stringify(await jsonOf(answer));
      expect(text).not.toContain("birthYear");
      expect(text).not.toContain("78.5");
    }
  });

  it("goes with the account when it is deleted", async () => {
    const { alice } = await setup();
    await put(alice, body);
    expect((await request(app, "/api/v1/me/delete", { method: "POST", body: { password: testPassword }, cookie: alice.cookie })).status).toBe(204);
    expect((test.ctx.db.$client.query("SELECT count(*) AS n FROM nutrition_profiles").get() as { n: number }).n).toBe(0);
  });

  it("is reached by API keys with the profile scopes only", async () => {
    const { alice } = await setup();
    const profileWithKey = (secret: string, method?: string, value?: unknown) => requestWithKey(app, secret, "/api/v1/me/nutrition-profile", { method, body: value });
    const reader = createApiKey(test.ctx.db, alice.id, { name: "Reader", scopes: ["profile:read"] }).secret;
    const writer = createApiKey(test.ctx.db, alice.id, { name: "Writer", scopes: ["profile:write"] }).secret;
    const recipes = createApiKey(test.ctx.db, alice.id, { name: "Recipes", scopes: ["recipes:read", "recipes:write"] }).secret;
    expect((await profileWithKey(writer, "PUT", body)).status).toBe(200);
    expect((await jsonOf(await profileWithKey(reader))).profile).toMatchObject(body);
    expect((await profileWithKey(reader, "PUT", body)).status).toBe(403);
    expect((await profileWithKey(recipes)).status).toBe(403);
  });
});

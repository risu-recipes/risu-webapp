import { maxDisplayNameLength } from "@risu/shared/user";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { cookieOf, createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

describe("GET /api/v1/me", () => {
  it("answers 401 for visitors", async () => {
    const response = await request(createApp(test.ctx), "/api/v1/me");
    expect(response.status).toBe(401);
    expect(await jsonOf(response)).toMatchObject({ error: "unauthorized" });
  });

  it("returns the public profile and role, without secrets", async () => {
    const { cookie, id } = await createTestUser(test.ctx, { email: "ada@example.com" });
    const response = await request(createApp(test.ctx), "/api/v1/me", { cookie });
    expect(response.status).toBe(200);
    const { user } = await jsonOf(response);
    expect(user).toEqual({
      id,
      email: "ada@example.com",
      name: "ada",
      username: "ada",
      displayName: null,
      bio: null,
      locale: null,
      timezone: null,
      units: "original",
      theme: "system",
      showNutrition: true,
      planView: "week",
      image: null,
      role: "admin",
      emailVerified: false,
      twoFactorEnabled: false,
      createdAt: expect.any(String),
    });
  });

  it("answers 403 for a banned user", async () => {
    await createTestUser(test.ctx);
    const { cookie } = await createTestUser(test.ctx, { banned: true });
    expect((await request(createApp(test.ctx), "/api/v1/me", { cookie })).status).toBe(403);
  });
});

describe("PATCH /api/v1/me/preferences", () => {
  const patch = (cookie: string | undefined, body: unknown) => request(createApp(test.ctx), "/api/v1/me/preferences", { method: "PATCH", body, cookie });
  const me = async (cookie: string) => (await jsonOf(await request(createApp(test.ctx), "/api/v1/me", { cookie }))).user;

  it("answers 401 to visitors", async () => {
    expect((await patch(undefined, { units: "metric" })).status).toBe(401);
  });

  it("stores the preferences, returns the user and keeps what was not sent", async () => {
    const { cookie } = await createTestUser(test.ctx);
    const response = await patch(cookie, { units: "imperial", theme: "dark" });
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).user).toMatchObject({ units: "imperial", theme: "dark", locale: null });
    await patch(cookie, { locale: "de", timezone: "Europe/Berlin" });
    expect(await me(cookie)).toMatchObject({ units: "imperial", theme: "dark", locale: "de", timezone: "Europe/Berlin" });
    await patch(cookie, { locale: null, timezone: null });
    expect(await me(cookie)).toMatchObject({ locale: null, timezone: null, units: "imperial" });
  });

  it("stores a time zone under its one name, however it was spelled, and takes no bare offset", async () => {
    const { cookie } = await createTestUser(test.ctx);
    for (const spelling of ["europe/berlin", "eUrOpE/bErLiN", "EUROPE/BERLIN"]) {
      expect((await jsonOf(await patch(cookie, { timezone: spelling }))).user).toMatchObject({ timezone: "Europe/Berlin" });
    }
    for (const offset of ["+01:00", "-0330", "+01:01"]) {
      expect((await patch(cookie, { timezone: offset })).status).toBe(400);
    }
    expect(await me(cookie)).toMatchObject({ timezone: "Europe/Berlin" });
  });

  it("turns the nutrition estimate off and on again", async () => {
    const { cookie } = await createTestUser(test.ctx);
    expect((await jsonOf(await patch(cookie, { showNutrition: false }))).user).toMatchObject({ showNutrition: false, units: "original" });
    expect(await me(cookie)).toMatchObject({ showNutrition: false });
    await patch(cookie, { showNutrition: true });
    expect(await me(cookie)).toMatchObject({ showNutrition: true });
  });

  it("remembers how the meal plan is shown", async () => {
    const { cookie } = await createTestUser(test.ctx);
    expect((await jsonOf(await patch(cookie, { planView: "month" }))).user).toMatchObject({ planView: "month" });
    expect(await me(cookie)).toMatchObject({ planView: "month", theme: "system" });
  });

  it("rejects unknown values, unknown fields and an empty patch", async () => {
    const { cookie } = await createTestUser(test.ctx);
    for (const body of [{ units: "cubits" }, { theme: "blue" }, { showNutrition: "no" }, { planView: "year" }, { locale: "fr" }, { timezone: "Mars/Base" }, { role: "admin" }, {}]) {
      expect((await patch(cookie, body)).status).toBe(400);
    }
    expect(await me(cookie)).toMatchObject({ units: "original", theme: "system" });
  });

  it("only changes the signed-in user", async () => {
    const first = await createTestUser(test.ctx);
    const second = await createTestUser(test.ctx);
    await patch(second.cookie, { units: "metric" });
    expect(await me(first.cookie)).toMatchObject({ units: "original" });
  });

  it("is not reachable through Better Auth's own update route", async () => {
    const { cookie } = await createTestUser(test.ctx);
    await request(createApp(test.ctx), "/api/auth/update-user", { method: "POST", body: { units: "bogus", theme: "bogus", showNutrition: false, planView: "month" }, cookie });
    expect(await me(cookie)).toMatchObject({ units: "original", theme: "system", showNutrition: true, planView: "week" });
  });
});

describe("PATCH /api/v1/me/profile", () => {
  const patch = (cookie: string | undefined, body: unknown) => request(createApp(test.ctx), "/api/v1/me/profile", { method: "PATCH", body, cookie });

  it("answers 401 to visitors", async () => {
    expect((await patch(undefined, { bio: "Hi" })).status).toBe(401);
  });

  it("sets and clears display name and bio, trimmed", async () => {
    const { cookie } = await createTestUser(test.ctx);
    const first = await jsonOf(await patch(cookie, { displayName: "  Ada L.  ", bio: "I bake." }));
    expect(first.user).toMatchObject({ displayName: "Ada L.", bio: "I bake." });
    const second = await jsonOf(await patch(cookie, { bio: "  " }));
    expect(second.user).toMatchObject({ displayName: "Ada L.", bio: null });
  });

  it("keeps the display name rule of setup, so the first admin's name can be saved again", async () => {
    const name = "a".repeat(maxDisplayNameLength);
    const setup = await request(createApp(test.ctx), "/api/v1/setup", { body: { email: "admin@example.com", password: testPassword, displayName: name } });
    expect(setup.status).toBe(201);
    const response = await patch(cookieOf(setup), { displayName: name, bio: "Hi" });
    expect(response.status).toBe(200);
    expect((await patch(cookieOf(setup), { displayName: `${name}a` })).status).toBe(400);
  });

  it("rejects texts that are too long, other fields and an empty patch", async () => {
    const { cookie } = await createTestUser(test.ctx);
    for (const body of [{ displayName: "a".repeat(51) }, { bio: "a".repeat(301) }, { email: "x@example.com" }, {}]) {
      expect((await patch(cookie, body)).status).toBe(400);
    }
  });
});

describe("POST /api/v1/me/delete", () => {
  const deleteMe = (cookie: string | undefined, body?: unknown) => request(createApp(test.ctx), "/api/v1/me/delete", { method: "POST", body: body ?? {}, cookie });
  const countOf = (sql: string, ...params: string[]) => (test.ctx.db.$client.query(sql).get(...params) as { n: number }).n;

  /** A signed-in user who has no password, like one who came in through OIDC */
  async function createPasswordlessUser() {
    const user = await createTestUser(test.ctx);
    test.ctx.db.$client.run("DELETE FROM account WHERE user_id = ?", [user.id]);
    return user;
  }

  it("needs a signed-in user", async () => {
    expect((await deleteMe(undefined)).status).toBe(401);
  });

  it("deletes the account for the right password and ends the session", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    test.ctx.db.$client.run("INSERT INTO two_factor (id, secret, backup_codes, user_id) VALUES ('t', 's', 'b', ?)", [user.id]);
    const response = await deleteMe(user.cookie, { password: testPassword });
    expect(response.status).toBe(204);
    expect(countOf("SELECT count(*) AS n FROM user WHERE id = ?", user.id)).toBe(0);
    expect(countOf("SELECT count(*) AS n FROM session WHERE user_id = ?", user.id)).toBe(0);
    expect(countOf("SELECT count(*) AS n FROM account WHERE user_id = ?", user.id)).toBe(0);
    expect(countOf("SELECT count(*) AS n FROM two_factor WHERE user_id = ?", user.id)).toBe(0);
    expect((await request(createApp(test.ctx), "/api/v1/me", { cookie: user.cookie })).status).toBe(401);
  });

  it("refuses a missing or wrong password and keeps the account", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    for (const body of [{}, { password: "not the password" }]) {
      const response = await deleteMe(user.cookie, body);
      expect(response.status).toBe(403);
      expect(await jsonOf(response)).toMatchObject({ error: "wrong_password" });
    }
    expect(countOf("SELECT count(*) AS n FROM user WHERE id = ?", user.id)).toBe(1);
  });

  it("refuses the last active admin, even with the right password", async () => {
    const admin = await createTestUser(test.ctx);
    const response = await deleteMe(admin.cookie, { password: testPassword });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toMatchObject({ error: "last_admin" });
    expect(countOf("SELECT count(*) AS n FROM user WHERE id = ?", admin.id)).toBe(1);
  });

  it("lets an admin go when another active admin is left", async () => {
    const first = await createTestUser(test.ctx);
    await createTestUser(test.ctx, { role: "admin" });
    expect((await deleteMe(first.cookie, { password: testPassword })).status).toBe(204);
  });

  it("lets an account without a password delete itself in a fresh session", async () => {
    await createTestUser(test.ctx);
    const user = await createPasswordlessUser();
    expect((await deleteMe(user.cookie)).status).toBe(204);
    expect(countOf("SELECT count(*) AS n FROM user WHERE id = ?", user.id)).toBe(0);
  });

  it("asks an account without a password to sign in again when the session is older than 10 minutes", async () => {
    await createTestUser(test.ctx);
    const user = await createPasswordlessUser();
    const elevenMinutesAgo = Date.now() - 11 * 60 * 1000;
    test.ctx.db.$client.run("UPDATE session SET created_at = ? WHERE user_id = ?", [elevenMinutesAgo, user.id]);
    const response = await deleteMe(user.cookie);
    expect(response.status).toBe(403);
    expect(await jsonOf(response)).toMatchObject({ error: "reauth_required" });
    expect(countOf("SELECT count(*) AS n FROM user WHERE id = ?", user.id)).toBe(1);
  });

  it("rejects unknown fields", async () => {
    const user = await createTestUser(test.ctx);
    expect((await deleteMe(user.cookie, { password: testPassword, force: true })).status).toBe(400);
  });
});

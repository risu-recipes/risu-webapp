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

const body = { email: "admin@example.com", password: testPassword, displayName: "Ada" };

function userCount(): number {
  return (test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get() as { n: number }).n;
}

describe("/api/v1/setup", () => {
  it("reports that an empty instance needs setup", async () => {
    const response = await request(createApp(test.ctx), "/api/v1/setup");
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toEqual({ needsSetup: true });
  });

  it("creates the first account as admin, signs it in, and then reports no setup needed", async () => {
    const app = createApp(test.ctx);
    const response = await request(app, "/api/v1/setup", { body });
    expect(response.status).toBe(201);
    expect((await jsonOf(response)).user).toMatchObject({ email: "admin@example.com", displayName: "Ada", name: "Ada", role: "admin" });

    const me = await request(app, "/api/v1/me", { cookie: cookieOf(response) });
    expect(me.status).toBe(200);
    expect((await jsonOf(me)).user.role).toBe("admin");
    expect(await (await request(app, "/api/v1/setup")).json()).toEqual({ needsSetup: false });
  });

  it("answers 409 once an account exists", async () => {
    const app = createApp(test.ctx);
    expect((await request(app, "/api/v1/setup", { body })).status).toBe(201);
    const again = await request(app, "/api/v1/setup", { body: { ...body, email: "other@example.com" } });
    expect(again.status).toBe(409);
    expect((await jsonOf(again)).error).toBe("conflict");
    expect(userCount()).toBe(1);
  });

  it("answers 409 when the account was created another way", async () => {
    await createTestUser(test.ctx);
    expect((await request(createApp(test.ctx), "/api/v1/setup", { body })).status).toBe(409);
  });

  it("creates exactly one admin when requests arrive at the same time", async () => {
    const app = createApp(test.ctx);
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) => request(app, "/api/v1/setup", { body: { ...body, email: `admin${i}@example.com` } }))
    );
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
    expect(userCount()).toBe(1);
    expect(test.ctx.db.$client.query("SELECT role FROM user").get()).toEqual({ role: "admin" });
  });

  it("validates the body", async () => {
    const app = createApp(test.ctx);
    const response = await request(app, "/api/v1/setup", { body: { email: "nope", password: "short" } });
    expect(response.status).toBe(400);
    const json = await jsonOf(response);
    expect(json.error).toBe("validation_failed");
    expect(json.issues.map((issue: { path: string[] }) => issue.path[0]).sort()).toEqual(["email", "password"]);
    expect((await request(app, "/api/v1/setup", { body: { ...body, role: "user" } })).status).toBe(400);
    expect(userCount()).toBe(0);
  });

  it("takes a display name of at most 50 characters", async () => {
    const app = createApp(test.ctx);
    const tooLong = await request(app, "/api/v1/setup", { body: { ...body, displayName: "x".repeat(51) } });
    expect(tooLong.status).toBe(400);
    expect((await jsonOf(tooLong)).error).toBe("validation_failed");
    expect(userCount()).toBe(0);
    expect((await request(app, "/api/v1/setup", { body: { ...body, displayName: "x".repeat(50) } })).status).toBe(201);
  });

  it("names the admin after the chosen username, not the email address, when no display name is given", async () => {
    const response = await request(createApp(test.ctx), "/api/v1/setup", { body: { email: "jane.private@example.com", password: testPassword, username: "kitchen-boss" } });
    expect(response.status).toBe(201);
    expect((await jsonOf(response)).user.name).toBe("kitchen-boss");
  });

  it("shortens a long email name when no display name or username is given", async () => {
    const response = await request(createApp(test.ctx), "/api/v1/setup", { body: { email: `${"a".repeat(60)}@example.com`, password: testPassword } });
    expect(response.status).toBe(201);
    expect((await jsonOf(response)).user.name).toBe("a".repeat(50));
  });

  it("refuses an address under the reserved invalid domain", async () => {
    const app = createApp(test.ctx);
    const response = await request(app, "/api/v1/setup", { body: { ...body, email: "admin@home.invalid" } });
    expect(response.status).toBe(400);
    expect((await jsonOf(response)).error).toBe("validation_failed");
    expect(await (await request(app, "/api/v1/setup")).json()).toEqual({ needsSetup: true });
  });

  it("is refused while password login is off", async () => {
    const off = createTestContext({ RISU_AUTH_PASSWORD_LOGIN: "false" });
    try {
      expect((await request(createApp(off.ctx), "/api/v1/setup", { body })).status).toBe(403);
    } finally {
      off.cleanup();
    }
  });
});

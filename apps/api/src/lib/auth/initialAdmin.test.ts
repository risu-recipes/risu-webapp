import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../../app";
import { cookieOf, jsonOf, request, testPassword } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { ensureInitialAdmin } from "./initialAdmin";

let test: ReturnType<typeof createTestContext> | undefined;

afterEach(() => {
  test?.cleanup();
  test = undefined;
});

const env = { RISU_AUTH_INITIAL_ADMIN_EMAIL: "root@example.com", RISU_AUTH_INITIAL_ADMIN_PASSWORD: testPassword };

describe("ensureInitialAdmin", () => {
  it("creates the admin from the config on an empty instance and logs once", async () => {
    test = createTestContext(env);
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await ensureInitialAdmin(test.ctx)).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }

    const app = createApp(test.ctx);
    expect(await (await request(app, "/api/v1/setup")).json()).toEqual({ needsSetup: false });
    const signIn = await request(app, "/api/auth/sign-in/email", { body: { email: "root@example.com", password: testPassword } });
    const me = await request(app, "/api/v1/me", { cookie: cookieOf(signIn) });
    expect((await jsonOf(me)).user).toMatchObject({ email: "root@example.com", role: "admin" });
  });

  it("does nothing on the next start", async () => {
    test = createTestContext(env);
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      await ensureInitialAdmin(test.ctx);
      expect(await ensureInitialAdmin(test.ctx)).toBe(false);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 1 });
  });

  it("does nothing when the config has no admin", async () => {
    test = createTestContext();
    expect(await ensureInitialAdmin(test.ctx)).toBe(false);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 0 });
  });

  it("ignores a half-set admin", async () => {
    test = createTestContext({ RISU_AUTH_INITIAL_ADMIN_EMAIL: "root@example.com" });
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await ensureInitialAdmin(test.ctx)).toBe(false);
    } finally {
      warn.mockRestore();
    }
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 0 });
  });

  it("fails loudly for a password Better Auth rejects", async () => {
    test = createTestContext({ ...env, RISU_AUTH_INITIAL_ADMIN_PASSWORD: "short" });
    await expect(ensureInitialAdmin(test.ctx)).rejects.toThrow();
  });
});

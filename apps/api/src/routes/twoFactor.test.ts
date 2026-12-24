import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { disableTwoFactor } from "../lib/auth/password/twoFactor";
import { updateSettings } from "../lib/instance/settings";
import { cookieOf, createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { secretOfUri, totpCode, wrongCode } from "../test/totp";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

function post(path: string, body: unknown, cookie?: string) {
  return request(app, `/api/auth${path}`, { body, cookie });
}

/** A user with 2FA fully set up; `cookie` is the session after setup */
async function userWithTwoFactor(email = "ada@example.com") {
  const user = await createTestUser(test.ctx, { email });
  const enabled = await post("/two-factor/enable", { password: testPassword }, user.cookie);
  const { totpURI, backupCodes } = await jsonOf(enabled);
  const secret = secretOfUri(totpURI);
  const verified = await post("/two-factor/verify-totp", { code: totpCode(secret) }, cookieOf(enabled) || user.cookie);
  expect(verified.status).toBe(200);
  return { ...user, secret, backupCodes: backupCodes as string[], cookie: cookieOf(verified) || user.cookie };
}

/** Signs in with the password; the response is the "2FA required" state, `cookie` carries the challenge */
async function signInStep(email: string) {
  const response = await post("/sign-in/email", { email, password: testPassword });
  return { response, body: await jsonOf(response), cookie: cookieOf(response) };
}

async function meOf(cookie: string) {
  return request(app, "/api/v1/me", { cookie });
}

describe("setting up two-factor authentication", () => {
  it("needs a session and the password", async () => {
    const user = await createTestUser(test.ctx);
    expect((await post("/two-factor/enable", { password: testPassword })).status).toBe(401);
    expect((await post("/two-factor/enable", {}, user.cookie)).status).toBe(400);
    expect((await post("/two-factor/enable", { password: "not the password" }, user.cookie)).status).toBe(400);
    expect((await jsonOf(await meOf(user.cookie))).user.twoFactorEnabled).toBe(false);
  });

  it("returns the secret URI and backup codes, and is only on after a valid code", async () => {
    const user = await createTestUser(test.ctx, { email: "ada@example.com" });
    const enabled = await post("/two-factor/enable", { password: testPassword }, user.cookie);
    expect(enabled.status).toBe(200);
    const { totpURI, backupCodes } = await jsonOf(enabled);
    expect(totpURI).toStartWith("otpauth://totp/");
    expect(backupCodes).toHaveLength(10);

    // Not on yet: signing in still needs no code
    expect((await signInStep("ada@example.com")).body.twoFactorRedirect).toBeUndefined();

    const cookie = cookieOf(enabled) || user.cookie;
    const secret = secretOfUri(totpURI);
    const wrong = await post("/two-factor/verify-totp", { code: wrongCode(secret) }, cookie);
    expect(wrong.status).toBe(401);
    expect((await jsonOf(await meOf(cookie))).user.twoFactorEnabled).toBe(false);

    const verified = await post("/two-factor/verify-totp", { code: totpCode(secret) }, cookie);
    expect(verified.status).toBe(200);
    expect((await jsonOf(await meOf(cookieOf(verified)))).user.twoFactorEnabled).toBe(true);
  });

  it("uses the instance name as the issuer, also after an admin renames the instance", async () => {
    const user = await createTestUser(test.ctx);
    const first = await jsonOf(await post("/two-factor/enable", { password: testPassword }, user.cookie));
    expect(new URL(first.totpURI).searchParams.get("issuer")).toBe("Risu");

    updateSettings(test.ctx, { instanceName: "Kitchen of Ada" });
    const second = await jsonOf(await post("/two-factor/enable", { password: testPassword }, user.cookie));
    expect(new URL(second.totpURI).searchParams.get("issuer")).toBe("Kitchen of Ada");
  });

  it("does not enable twice", async () => {
    const user = await userWithTwoFactor();
    const again = await post("/two-factor/enable", { password: testPassword }, user.cookie);
    expect(again.status).toBe(400);
  });

  it("never returns the stored secret or backup codes with the profile", async () => {
    const user = await userWithTwoFactor();
    const text = JSON.stringify(await jsonOf(await meOf(user.cookie)));
    expect(text).not.toContain(user.secret);
    expect(text).not.toContain(user.backupCodes[0]!);
  });
});

describe("signing in with two-factor authentication", () => {
  it("answers with the 2FA state and no session until a code is verified", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    expect(step.response.status).toBe(200);
    expect(step.body).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect((await meOf(step.cookie)).status).toBe(401);
  });

  it("completes with a valid TOTP code", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    const done = await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie);
    expect(done.status).toBe(200);
    expect((await meOf(cookieOf(done))).status).toBe(200);
  });

  it("refuses a wrong code and keeps the challenge open for the right one", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    expect((await post("/two-factor/verify-totp", { code: wrongCode(user.secret) }, step.cookie)).status).toBe(401);
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie)).status).toBe(200);
  });

  it("refuses a code request without a sign-in attempt", async () => {
    const user = await userWithTwoFactor();
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) })).status).toBe(401);
    expect((await post("/two-factor/verify-backup-code", { code: user.backupCodes[0] })).status).toBe(401);
  });

  it("uses a challenge once", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie)).status).toBe(200);
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie)).status).toBe(401);
  });

  it("does not let a wrong password reach the second step", async () => {
    const user = await userWithTwoFactor();
    const response = await post("/sign-in/email", { email: user.email, password: "not the password" });
    expect(response.status).toBe(401);
    expect(cookieOf(response)).not.toContain("two_factor");
  });
});

describe("backup codes", () => {
  it("log in once each", async () => {
    const user = await userWithTwoFactor();
    const [first, second] = user.backupCodes;

    const step = await signInStep(user.email);
    const done = await post("/two-factor/verify-backup-code", { code: first }, step.cookie);
    expect(done.status).toBe(200);
    expect((await meOf(cookieOf(done))).status).toBe(200);

    const again = await signInStep(user.email);
    expect((await post("/two-factor/verify-backup-code", { code: first }, again.cookie)).status).toBe(401);
    expect((await post("/two-factor/verify-backup-code", { code: second }, again.cookie)).status).toBe(200);
  });

  it("are replaced by generating new ones, which needs the password", async () => {
    const user = await userWithTwoFactor();
    expect((await post("/two-factor/generate-backup-codes", {}, user.cookie)).status).toBe(400);
    expect((await post("/two-factor/generate-backup-codes", { password: "not the password" }, user.cookie)).status).toBe(400);
    expect((await post("/two-factor/generate-backup-codes", { password: testPassword })).status).toBe(401);

    const generated = await post("/two-factor/generate-backup-codes", { password: testPassword }, user.cookie);
    expect(generated.status).toBe(200);
    const { backupCodes } = await jsonOf(generated);
    expect(backupCodes).toHaveLength(10);
    expect(backupCodes.filter((code: string) => user.backupCodes.includes(code))).toEqual([]);

    const step = await signInStep(user.email);
    expect((await post("/two-factor/verify-backup-code", { code: user.backupCodes[0] }, step.cookie)).status).toBe(401);
    expect((await post("/two-factor/verify-backup-code", { code: backupCodes[0] }, step.cookie)).status).toBe(200);
  });

  it("cannot be generated for an account without 2FA", async () => {
    const user = await createTestUser(test.ctx);
    expect((await post("/two-factor/generate-backup-codes", { password: testPassword }, user.cookie)).status).toBe(400);
  });
});

describe("lockout", () => {
  it("locks the account after repeated wrong codes, even for the right code and a new sign-in", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await post("/two-factor/verify-totp", { code: wrongCode(user.secret) }, step.cookie)).status).toBe(401);
    }
    const locked = await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie);
    expect(locked.status).toBe(429);

    const next = await signInStep(user.email);
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, next.cookie)).status).toBe(429);
    expect((await post("/two-factor/verify-backup-code", { code: user.backupCodes[0] }, next.cookie)).status).toBe(429);
  });

  it("counts wrong backup codes too", async () => {
    const user = await userWithTwoFactor();
    const step = await signInStep(user.email);
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await post("/two-factor/verify-backup-code", { code: "wrong-code" }, step.cookie)).status).toBe(401);
    }
    expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie)).status).toBe(429);
  });

  it("resets the count after a successful code", async () => {
    const user = await userWithTwoFactor();
    for (let round = 0; round < 3; round++) {
      const step = await signInStep(user.email);
      for (let attempt = 0; attempt < 3; attempt++) {
        await post("/two-factor/verify-totp", { code: wrongCode(user.secret) }, step.cookie);
      }
      expect((await post("/two-factor/verify-totp", { code: totpCode(user.secret) }, step.cookie)).status).toBe(200);
    }
  });
});

describe("turning two-factor authentication off", () => {
  it("needs the password and then signs in without a code", async () => {
    const user = await userWithTwoFactor();
    expect((await post("/two-factor/disable", {}, user.cookie)).status).toBe(400);
    expect((await post("/two-factor/disable", { password: "not the password" }, user.cookie)).status).toBe(400);
    expect((await post("/two-factor/disable", { password: testPassword })).status).toBe(401);

    const off = await post("/two-factor/disable", { password: testPassword }, user.cookie);
    expect(off.status).toBe(200);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM two_factor").get()).toEqual({ n: 0 });
    const signIn = await signInStep(user.email);
    expect(signIn.body.twoFactorRedirect).toBeUndefined();
    expect((await meOf(signIn.cookie)).status).toBe(200);
  });

  it("is possible for the server side with disableTwoFactor, without any code", async () => {
    const user = await userWithTwoFactor();
    const other = await userWithTwoFactor("other@example.com");
    disableTwoFactor(test.ctx, user.id);

    const signIn = await signInStep(user.email);
    expect(signIn.body.twoFactorRedirect).toBeUndefined();
    expect((await meOf(signIn.cookie)).status).toBe(200);
    // Only that account
    expect((await signInStep(other.email)).body.twoFactorRedirect).toBe(true);
  });
});

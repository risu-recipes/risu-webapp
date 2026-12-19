import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createResetLink } from "../lib/admin/users";
import { createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

const smtpEnv = {
  RISU_EMAIL_SMTP_HOST: "smtp.example.com",
  RISU_EMAIL_SMTP_USERNAME: "mailuser",
  RISU_EMAIL_SMTP_PASSWORD: "s3cret-pass",
  RISU_EMAIL_FROM: "Recipes <recipes@example.com>",
};

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test?.cleanup();
});

/** An instance with an admin; email is set up (recording mailer) unless `smtp` is false */
async function setup({ smtp = true, env = {} }: { smtp?: boolean; env?: Record<string, string> } = {}) {
  test = createTestContext({ ...(smtp ? smtpEnv : {}), ...env });
  const app = createApp(test.ctx);
  const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
  // Sign-up mails (verification) are not what these tests are about
  test.mail.sent.length = 0;
  return { app, admin };
}

describe("SMTP status", () => {
  it("is off without a host", async () => {
    const { app, admin } = await setup({ smtp: false });
    expect(await jsonOf(await request(app, "/api/v1/admin/settings", { cookie: admin.cookie }))).toMatchObject({ smtp: { enabled: false, host: "", from: "" } });
    expect(await jsonOf(await request(app, "/api/v1/instance"))).toMatchObject({ emailEnabled: false });
  });

  it("shows host and sender to admins, never the credentials", async () => {
    const { app, admin } = await setup();
    const response = await request(app, "/api/v1/admin/settings", { cookie: admin.cookie });
    expect(await jsonOf(response)).toMatchObject({ smtp: { enabled: true, host: "smtp.example.com", from: "Recipes <recipes@example.com>" } });
    const patched = await request(app, "/api/v1/admin/settings", { method: "PATCH", body: { publicContent: true }, cookie: admin.cookie });
    const text = await patched.text();
    expect(text).toContain("smtp.example.com");
    expect(text).not.toContain("s3cret-pass");
    expect(text).not.toContain("mailuser");
    expect(await jsonOf(await request(app, "/api/v1/instance"))).toMatchObject({ emailEnabled: true });
  });
});

describe("POST /api/v1/admin/settings/test-email", () => {
  it("answers 409 email_not_configured without SMTP", async () => {
    const { app, admin } = await setup({ smtp: false });
    const response = await request(app, "/api/v1/admin/settings/test-email", { method: "POST", body: {}, cookie: admin.cookie });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toMatchObject({ error: "email_not_configured" });
  });

  it("sends a test mail to the admin in their language", async () => {
    const { app, admin } = await setup({ env: { RISU_DEFAULTS_INSTANCE_NAME: "Grandma's" } });
    test.ctx.db.$client.run("UPDATE user SET locale = 'de' WHERE id = ?", [admin.id]);
    const response = await request(app, "/api/v1/admin/settings/test-email", { method: "POST", body: {}, cookie: admin.cookie });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toEqual({ sentTo: "admin@example.com" });
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "admin@example.com", subject: "Test-E-Mail von Grandma's" });
  });

  it("answers 502 email_failed with a short reason when delivery fails", async () => {
    const { app, admin } = await setup();
    test.mail.failNext("EAUTH");
    const response = await request(app, "/api/v1/admin/settings/test-email", { method: "POST", body: {}, cookie: admin.cookie });
    expect(response.status).toBe(502);
    const body = await jsonOf(response);
    expect(body).toEqual({ error: "email_failed", message: "The test email could not be sent (EAUTH)" });
  });

  it("is for admins only", async () => {
    const { app } = await setup();
    const user = await createTestUser(test.ctx);
    test.mail.sent.length = 0;
    expect((await request(app, "/api/v1/admin/settings/test-email", { method: "POST", body: {}, cookie: user.cookie })).status).toBe(403);
    expect(test.mail.sent).toHaveLength(0);
  });
});

describe("invite mails", () => {
  const invite = (app: ReturnType<typeof createApp>, cookie: string, body: object) =>
    request(app, "/api/v1/admin/invites", { method: "POST", body, cookie });

  it("mails an invite for an address and still returns the link", async () => {
    const { app, admin } = await setup({ env: { RISU_DEFAULTS_LANGUAGE: "de" } });
    const response = await invite(app, admin.cookie, { email: "Friend@Example.com", expiresInDays: 3 });
    expect(response.status).toBe(201);
    const created = await jsonOf(response);
    expect(created.emailStatus).toBe("sent");
    expect(created.link).toContain("/register?invite=");
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0].to).toBe("friend@example.com");
    expect(test.mail.sent[0].subject).toBe("Du bist zu Risu eingeladen");
    expect(test.mail.sent[0].text).toContain(created.link);
    expect(test.mail.sent[0].text).toContain("3 Tage");
  });

  it("does not mail an invite without an address", async () => {
    const { app, admin } = await setup();
    expect(await jsonOf(await invite(app, admin.cookie, {}))).toMatchObject({ emailStatus: "not_sent" });
    expect(test.mail.sent).toHaveLength(0);
  });

  it("does not mail without SMTP", async () => {
    const { app, admin } = await setup({ smtp: false });
    expect(await jsonOf(await invite(app, admin.cookie, { email: "friend@example.com" }))).toMatchObject({ emailStatus: "not_sent" });
    expect(test.mail.sent).toHaveLength(0);
  });

  it("keeps the invite and its link when the mail fails", async () => {
    const { app, admin } = await setup();
    test.mail.failNext();
    const response = await invite(app, admin.cookie, { email: "friend@example.com" });
    expect(response.status).toBe(201);
    expect(await jsonOf(response)).toMatchObject({ emailStatus: "failed", link: expect.stringContaining("invite=") });
    const list = await jsonOf(await request(app, "/api/v1/admin/invites", { cookie: admin.cookie }));
    expect(list.items).toHaveLength(1);
  });
});

describe("password reset mails", () => {
  const forgot = (app: ReturnType<typeof createApp>, email: string) =>
    request(app, "/api/auth/request-password-reset", { body: { email, redirectTo: "/reset-password" } });

  it("mails the link to a person who asks for it themselves", async () => {
    const { app } = await setup();
    await createTestUser(test.ctx, { email: "forgot@example.com" });
    test.mail.sent.length = 0;
    expect((await forgot(app, "forgot@example.com")).status).toBe(200);
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "forgot@example.com", subject: "Reset your password for Risu" });
    const link = test.mail.sent[0].text.match(/https:\/\/recipes\.example\.com\/reset-password\/\S+/)?.[0];
    expect(link).toBeDefined();

    // The mailed link works
    const token = link!.split("/").pop()!;
    const reset = await request(app, "/api/auth/reset-password", { body: { token, newPassword: "a brand new password" } });
    expect(reset.status).toBe(200);
  });

  it("writes in the user's language", async () => {
    const { app } = await setup();
    const user = await createTestUser(test.ctx, { email: "forgot@example.com" });
    test.ctx.db.$client.run("UPDATE user SET locale = 'de' WHERE id = ?", [user.id]);
    test.mail.sent.length = 0;
    await forgot(app, "forgot@example.com");
    expect(test.mail.sent[0].subject).toBe("Setze dein Passwort für Risu zurück");
  });

  it("answers the same and mails nothing for an unknown address", async () => {
    const { app } = await setup();
    expect((await forgot(app, "nobody@example.com")).status).toBe(200);
    expect(test.mail.sent).toHaveLength(0);
  });

  it("answers 200 and mails nothing visible without SMTP", async () => {
    const { app } = await setup({ smtp: false });
    await createTestUser(test.ctx, { email: "forgot@example.com" });
    expect((await forgot(app, "forgot@example.com")).status).toBe(200);
    expect(test.mail.sent).toHaveLength(0);
  });

  it("still answers 200 when the mail cannot be sent", async () => {
    const { app } = await setup();
    await createTestUser(test.ctx, { email: "forgot@example.com" });
    test.mail.failNext();
    expect((await forgot(app, "forgot@example.com")).status).toBe(200);
  });

  it("answers without waiting for the mail server, so a known address does not take longer", async () => {
    const { app } = await setup();
    await createTestUser(test.ctx, { email: "forgot@example.com" });
    let release = () => {};
    const sendMail = test.mail.sendMail;
    test.mail.sendMail = () => new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      const timedOut = new Promise<"timed out">((resolve) => setTimeout(resolve, 2000, "timed out"));
      const answered = await Promise.race([forgot(app, "forgot@example.com"), timedOut]);
      expect(answered).not.toBe("timed out");
      expect((answered as Response).status).toBe(200);
    } finally {
      release();
      test.mail.sendMail = sendMail;
    }
  });

  it("mails nothing to an account without a password, and answers the same as for an unknown address", async () => {
    const { app } = await setup();
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email) VALUES ('sso-only', 'S', 'sso-only', 'sso@example.com')");
    expect((await forgot(app, "sso@example.com")).status).toBe(200);
    expect(test.mail.sent).toHaveLength(0);
  });

  it("mails an admin's link to the user and shows the admin only that it was sent", async () => {
    const { app, admin } = await setup();
    const user = await createTestUser(test.ctx, { email: "forgot@example.com" });
    test.mail.sent.length = 0;
    const response = await request(app, `/api/v1/admin/users/${user.id}/reset-link`, { method: "POST", cookie: admin.cookie });
    expect(response.status).toBe(201);
    const body = await jsonOf(response);
    expect(body.link).toBeNull();
    expect(JSON.stringify(body)).not.toContain("/reset-password/");
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "forgot@example.com" });
    expect(test.mail.sent[0].text).toContain("https://recipes.example.com/reset-password/");
  });

  it("mails an admin's link to an account without a password too", async () => {
    const { admin } = await setup();
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email) VALUES ('sso-only', 'S', 'sso-only', 'sso@example.com')");
    expect((await createResetLink(test.ctx, "sso-only")).link).toBeNull();
    expect(test.mail.sent[0]).toMatchObject({ to: "sso@example.com" });
    expect(admin.id).toBeTruthy();
  });

  it("answers 502 email_failed when the admin's reset mail cannot be sent", async () => {
    const { app, admin } = await setup();
    const user = await createTestUser(test.ctx, { email: "forgot@example.com" });
    test.mail.failNext();
    const response = await request(app, `/api/v1/admin/users/${user.id}/reset-link`, { method: "POST", cookie: admin.cookie });
    expect(response.status).toBe(502);
    expect((await jsonOf(response)).error).toBe("email_failed");
  });
});

describe("account mails", () => {
  it("sends a verification mail on sign-up when SMTP is on", async () => {
    await setup();
    await createTestUser(test.ctx, { email: "new@example.com" });
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "new@example.com", subject: "Confirm your email address for Risu" });
    expect(test.mail.sent[0].text).toContain("/api/auth/verify-email?token=");
  });

  it("sends the verification link again to the signed-in user, and /me says whether it is verified", async () => {
    const { app } = await setup();
    const user = await createTestUser(test.ctx, { email: "again@example.com" });
    test.mail.sent.length = 0;
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: user.cookie }))).user.emailVerified).toBe(false);
    const response = await request(app, "/api/auth/send-verification-email", { body: { email: "again@example.com", callbackURL: "/settings/security" }, cookie: user.cookie });
    expect(response.status).toBe(200);
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "again@example.com", subject: "Confirm your email address for Risu" });
    const token = new URL(/https?:\/\/\S+verify-email\?\S+/.exec(test.mail.sent[0].text)![0]).searchParams.get("token")!;
    const verified = await request(app, `/api/auth/verify-email?token=${token}&callbackURL=/settings/security`, { method: "GET", cookie: user.cookie });
    expect([200, 302]).toContain(verified.status);
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: user.cookie }))).user.emailVerified).toBe(true);
  });

  it("sends no verification mail without SMTP", async () => {
    await setup({ smtp: false });
    await createTestUser(test.ctx, { email: "new@example.com" });
    expect(test.mail.sent).toHaveLength(0);
  });

  it("asks the new address to confirm a change instead of switching at once", async () => {
    const { app } = await setup();
    const user = await createTestUser(test.ctx, { email: "me@example.com" });
    test.mail.sent.length = 0;
    const response = await request(app, "/api/auth/change-email", { body: { newEmail: "me-new@example.com", currentPassword: testPassword }, cookie: user.cookie });
    expect(response.status).toBe(200);
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0].to).toBe("me-new@example.com");
    expect(test.ctx.db.$client.query("SELECT email FROM user WHERE id = ?").get(user.id)).toEqual({ email: "me@example.com" });
  });

  it("asks the current address first when it is verified", async () => {
    const { app } = await setup();
    const user = await createTestUser(test.ctx, { email: "me@example.com" });
    test.ctx.db.$client.run("UPDATE user SET email_verified = 1 WHERE id = ?", [user.id]);
    test.mail.sent.length = 0;
    const response = await request(app, "/api/auth/change-email", { body: { newEmail: "me-new@example.com", currentPassword: testPassword }, cookie: user.cookie });
    expect(response.status).toBe(200);
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: "me@example.com", subject: "Confirm your new email address for Risu" });
    expect(test.mail.sent[0].text).toContain("me-new@example.com");
  });

  it("changes an unverified address directly without SMTP", async () => {
    const { app } = await setup({ smtp: false });
    const user = await createTestUser(test.ctx, { email: "me@example.com" });
    expect((await request(app, "/api/auth/change-email", { body: { newEmail: "me-new@example.com", currentPassword: testPassword }, cookie: user.cookie })).status).toBe(200);
    expect(test.ctx.db.$client.query("SELECT email FROM user WHERE id = ?").get(user.id)).toEqual({ email: "me-new@example.com" });
    expect(test.mail.sent).toHaveLength(0);
  });
});

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createInvite, revokeInvite } from "../lib/invites/invites";
import { cookieOf, createTestUser, jsonOf, testOrigin, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let adminId: string;

async function setup(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext(env);
  adminId = (await createTestUser(test.ctx, { email: "admin@example.com" })).id;
  return createApp(test.ctx);
}

afterEach(() => {
  test?.cleanup();
});

beforeEach(() => {
  test = createTestContext();
});

function signUp(app: ReturnType<typeof createApp>, email: string, token?: string) {
  return app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", "origin": testOrigin, ...(token ? { "x-invite-token": token } : {}) },
    body: JSON.stringify({ email, password: testPassword, name: email.split("@")[0] }),
  });
}

function tokenOf(link: string): string {
  return new URL(link).searchParams.get("invite")!;
}

function row(email: string) {
  return test.ctx.db.$client.query("SELECT role FROM user WHERE email = ?").get(email);
}

describe("registration mode open", () => {
  it("lets anyone sign up, as a regular user", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const response = await signUp(app, "anyone@example.com");
    expect(response.status).toBe(200);
    expect(row("anyone@example.com")).toEqual({ role: "user" });
  });

  it("still uses up an invite meant for the address, and tells its creator", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const { link, id } = createInvite(test.ctx, { createdBy: adminId, email: "bob@example.com" });
    expect((await signUp(app, "Bob@example.com", tokenOf(link))).status).toBe(200);
    const bob = test.ctx.db.$client.query("SELECT id FROM user WHERE email = 'bob@example.com'").get() as { id: string };
    expect(test.ctx.db.$client.query("SELECT used_by FROM invites WHERE id = ?").get(id)).toEqual({ used_by: bob.id });
    expect(test.ctx.db.$client.query("SELECT user_id FROM notifications WHERE kind = 'invite_accepted'").all()).toEqual([{ user_id: adminId }]);
  });

  it("uses up an invite for anyone that comes with a sign-up, once", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const { link, id } = createInvite(test.ctx, { createdBy: adminId });
    expect((await signUp(app, "carol@example.com", tokenOf(link))).status).toBe(200);
    const carol = test.ctx.db.$client.query("SELECT id FROM user WHERE email = 'carol@example.com'").get() as { id: string };
    expect(test.ctx.db.$client.query("SELECT used_by FROM invites WHERE id = ?").get(id)).toEqual({ used_by: carol.id });
    // The used invite does not claim a second person, who still signs up while it is open
    expect((await signUp(app, "dan@example.com", tokenOf(link))).status).toBe(200);
    expect(test.ctx.db.$client.query("SELECT used_by FROM invites WHERE id = ?").get(id)).toEqual({ used_by: carol.id });
  });

  it("leaves an invite meant for someone else open", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const { link, id } = createInvite(test.ctx, { createdBy: adminId, email: "bob@example.com" });
    expect((await signUp(app, "mallory@example.com", tokenOf(link))).status).toBe(200);
    expect(test.ctx.db.$client.query("SELECT used_at, used_by FROM invites WHERE id = ?").get(id)).toEqual({ used_at: null, used_by: null });
  });
});

describe("registration mode closed", () => {
  it("refuses sign-up, with or without an invite", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    const { link } = createInvite(test.ctx, { createdBy: adminId });
    expect((await signUp(app, "a@example.com")).status).toBe(403);
    expect((await signUp(app, "a@example.com", tokenOf(link))).status).toBe(403);
    expect(row("a@example.com")).toBeNull();
  });

  it("refuses to create invites, which could not be used", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const response = await app.request("/api/v1/admin/invites", {
      method: "POST",
      headers: { "content-type": "application/json", "origin": testOrigin, "cookie": admin.cookie },
      body: JSON.stringify({}),
    });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toMatchObject({ error: "registration_closed" });
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM invites").get()).toEqual({ n: 0 });
  });

  it("still lets an admin create accounts", async () => {
    await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const created = await test.ctx.auth.api.createUser({
      body: { email: "made@example.com", password: testPassword, name: "Made", role: "user" },
      headers: new Headers({ cookie: admin.cookie }),
    });
    expect(created.user.email).toBe("made@example.com");
  });
});

describe("registration mode invite", () => {
  it("refuses sign-up without a token or with an unknown one", async () => {
    const app = await setup();
    expect((await signUp(app, "a@example.com")).status).toBe(403);
    expect((await signUp(app, "a@example.com", "nonsense")).status).toBe(403);
  });

  it("accepts a valid invite once, as a regular user, and records who used it", async () => {
    const app = await setup();
    const { link, id } = createInvite(test.ctx, { createdBy: adminId });
    const response = await signUp(app, "invited@example.com", tokenOf(link));
    expect(response.status).toBe(200);
    expect(cookieOf(response)).toContain("session_token");
    expect(row("invited@example.com")).toEqual({ role: "user" });

    const used = test.ctx.db.$client.query("SELECT used_at, used_by FROM invites WHERE id = ?").get(id) as { used_at: number; used_by: string };
    expect(used.used_at).toBeGreaterThan(0);
    expect(used.used_by).toBe((test.ctx.db.$client.query("SELECT id FROM user WHERE email = 'invited@example.com'").get() as { id: string }).id);

    expect((await signUp(app, "second@example.com", tokenOf(link))).status).toBe(403);
  });

  it("refuses expired and revoked invites", async () => {
    const app = await setup();
    const expired = createInvite(test.ctx, { createdBy: adminId }, new Date(Date.now() - 8 * 24 * 60 * 60 * 1000));
    const revoked = createInvite(test.ctx, { createdBy: adminId });
    expect(revokeInvite(test.ctx.db, revoked.id).revoked).toBe(true);
    expect((await signUp(app, "a@example.com", tokenOf(expired.link))).status).toBe(403);
    expect((await signUp(app, "b@example.com", tokenOf(revoked.link))).status).toBe(403);
  });

  it("holds an invite with an email to that email, case-insensitively", async () => {
    const app = await setup();
    const { link } = createInvite(test.ctx, { createdBy: adminId, email: "Meant@Example.com" });
    expect((await signUp(app, "other@example.com", tokenOf(link))).status).toBe(403);
    // The failed attempt does not use the invite up
    expect((await signUp(app, "MEANT@example.com", tokenOf(link))).status).toBe(200);
  });

  it("ignores any role in the sign-up body", async () => {
    const app = await setup();
    const { link } = createInvite(test.ctx, { createdBy: adminId });
    await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", "origin": testOrigin, "x-invite-token": tokenOf(link) },
      body: JSON.stringify({ email: "sneaky@example.com", password: testPassword, name: "S", role: "admin" }),
    });
    const created = row("sneaky@example.com");
    expect(created === null || (created as { role: string }).role === "user").toBe(true);
  });

  it("lets only one of several concurrent sign-ups use the same invite", async () => {
    const app = await setup();
    const { link } = createInvite(test.ctx, { createdBy: adminId });
    const responses = await Promise.all(Array.from({ length: 6 }, (_, i) => signUp(app, `racer${i}@example.com`, tokenOf(link))));
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE email LIKE 'racer%'").get()).toEqual({ n: 1 });
  });

  it("checks the invite publicly without revealing more than validity, email and who sent it", async () => {
    const app = await setup();
    const { link } = createInvite(test.ctx, { createdBy: adminId, email: "meant@example.com" });
    const good = await app.request(`/api/v1/invites/${tokenOf(link)}`);
    const inviter = test.ctx.db.$client.query("SELECT name FROM user WHERE id = ?").get(adminId) as { name: string };
    expect(await jsonOf(good)).toEqual({ valid: true, email: "meant@example.com", invitedBy: inviter.name });
    // A display name is what others see, so it is what the invited person sees
    test.ctx.db.$client.run("UPDATE user SET display_name = 'Anna' WHERE id = ?", [adminId]);
    expect((await jsonOf(await app.request(`/api/v1/invites/${tokenOf(link)}`))).invitedBy).toBe("Anna");
    const bad = await app.request("/api/v1/invites/nope");
    expect(await jsonOf(bad)).toEqual({ valid: false, email: null, invitedBy: null });
  });
});

describe("registration when the setting changes", () => {
  it("follows the admin's PATCH immediately", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    expect((await signUp(app, "a@example.com")).status).toBe(403);
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const patch = await app.request("/api/v1/admin/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json", "origin": testOrigin, "cookie": admin.cookie },
      body: JSON.stringify({ registration: "open" }),
    });
    expect(patch.status).toBe(200);
    expect((await signUp(app, "a@example.com")).status).toBe(200);
  });
});

import type { ApiKey, ApiKeyScope, CreatedApiKey } from "@risu/shared/apiKey";
import type { TestUser } from "../test/authHelpers";
import { apiKeyScopes, isAdminScope, maxApiKeysPerUser } from "@risu/shared/apiKey";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { apiKeys, user as userTable } from "../db/schema";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { deleteAccount } from "../lib/auth/account/accounts";
import { createTestUser, jsonOf, request, requestWithKey } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { expiryFor } from "../test/mcpHelpers";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const allScopes: ApiKeyScope[] = [...apiKeyScopes];
/** Every scope a normal user may put on a key */
const userScopes: ApiKeyScope[] = apiKeyScopes.filter((scope) => !isAdminScope(scope));

async function createKey(user: TestUser, body: Record<string, unknown> = {}): Promise<CreatedApiKey> {
  const scopes = (body.scopes as ApiKeyScope[] | undefined) ?? ["recipes:read"];
  const response = await request(app, "/api/v1/api-keys", { body: { name: "Script", scopes, expiresAt: expiryFor(scopes), ...body }, cookie: user.cookie });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

/** The first user of a fresh instance is the admin, so each test starts with one */
async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  return { admin, alice };
}

describe("managing keys", () => {
  it("creates a key, shows the secret once and lists it without the secret", async () => {
    const { alice } = await setup();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const created = await createKey(alice, { name: " Home Assistant ", scopes: ["recipes:read", "shopping_list:write"], expiresAt });
    expect(created.secret).toMatch(/^risu_/);
    expect(created.key).toMatchObject({ name: "Home Assistant", scopes: ["recipes:read", "shopping_list:write"], expiresAt, lastUsedAt: null, prefix: created.secret.slice(0, 13) });

    const listed = await request(app, "/api/v1/api-keys", { cookie: alice.cookie });
    const text = JSON.stringify(await jsonOf(listed));
    expect(text).toContain(created.key.id);
    expect(text).not.toContain(created.secret);
  });

  it("allows a limited number of keys per user", async () => {
    const { alice, admin } = await setup();
    for (let index = 0; index < maxApiKeysPerUser; index++) {
      createApiKey(test.ctx.db, alice.id, { name: `Key ${index}`, scopes: ["recipes:read"] });
    }
    const response = await request(app, "/api/v1/api-keys", { body: { name: "One more", scopes: ["recipes:read"] }, cookie: alice.cookie });
    expect(response.status).toBe(409);
    await createKey(admin);
  });

  it("stores a hash, not the secret", async () => {
    const { alice } = await setup();
    const created = await createKey(alice);
    const row = test.ctx.db.select().from(apiKeys).where(eq(apiKeys.id, created.key.id)).get()!;
    expect(row.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(created.secret);
  });

  it("lists only the user's own keys", async () => {
    const { admin, alice } = await setup();
    await createKey(admin, { name: "Admin key" });
    await createKey(alice, { name: "Mine" });
    const { keys } = (await jsonOf(await request(app, "/api/v1/api-keys", { cookie: alice.cookie }))) as { keys: ApiKey[] };
    expect(keys.map((key) => key.name)).toEqual(["Mine"]);
  });

  it("rejects bad input", async () => {
    const { alice } = await setup();
    const post = (body: unknown) => request(app, "/api/v1/api-keys", { body, cookie: alice.cookie });
    expect((await post({ name: "", scopes: ["recipes:read"] })).status).toBe(400);
    expect((await post({ name: "x", scopes: [] })).status).toBe(400);
    expect((await post({ name: "x", scopes: ["everything:write"] })).status).toBe(400);
    expect((await post({ name: "x", scopes: ["recipes:read"], expiresAt: new Date(Date.now() - 1000).toISOString() })).status).toBe(400);
  });

  it("gives admin scopes only to admins", async () => {
    const { admin, alice } = await setup();
    const refused = await request(app, "/api/v1/api-keys", { body: { name: "x", scopes: ["recipes:read", "admin:read"], expiresAt: expiryFor(["admin:read"]) }, cookie: alice.cookie });
    expect(refused.status).toBe(403);
    expect(await jsonOf(refused)).toMatchObject({ error: "forbidden" });
    expect((await createKey(admin, { scopes: ["admin:read", "admin:write"] })).key.scopes).toEqual(["admin:read", "admin:write"]);
  });

  it("revokes a key; the key stops working and others' keys cannot be revoked", async () => {
    const { admin, alice } = await setup();
    const created = await createKey(alice);
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(200);
    expect((await request(app, `/api/v1/api-keys/${created.key.id}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(404);
    expect((await request(app, `/api/v1/api-keys/${created.key.id}`, { method: "DELETE", cookie: alice.cookie })).status).toBe(204);
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(401);
    expect((await request(app, `/api/v1/api-keys/${created.key.id}`, { method: "DELETE", cookie: alice.cookie })).status).toBe(404);
  });

  it("needs a signed-in user", async () => {
    expect((await request(app, "/api/v1/api-keys")).status).toBe(401);
    expect((await request(app, "/api/v1/api-keys", { body: { name: "x", scopes: ["recipes:read"] } })).status).toBe(401);
  });

  it("is not available to banned users", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await request(app, "/api/v1/api-keys", { cookie: banned.cookie })).status).toBe(403);
  });
});

describe("authenticating with a key", () => {
  it("acts as the key's user and updates lastUsedAt", async () => {
    const { alice } = await setup();
    const created = await createKey(alice, { scopes: ["recipes:read", "recipes:write"] });
    const recipe = await requestWithKey(app, created.secret, "/api/v1/recipes", { body: { title: "Soup", language: "en" } });
    expect(recipe.status).toBe(201);
    expect(await jsonOf(recipe)).toMatchObject({ owner: { id: alice.id }, visibility: "private" });
    const mine = await jsonOf(await requestWithKey(app, created.secret, "/api/v1/recipes?scope=mine"));
    expect(mine.items).toHaveLength(1);

    const { keys } = (await jsonOf(await request(app, "/api/v1/api-keys", { cookie: alice.cookie }))) as { keys: ApiKey[] };
    expect(keys[0].lastUsedAt).not.toBeNull();
  });

  it("works on the shopping list with the shopping scope", async () => {
    const { alice } = await setup();
    const created = await createKey(alice, { scopes: ["shopping_list:read", "shopping_list:write"] });
    expect((await requestWithKey(app, created.secret, "/api/v1/shopping-list/items", { body: { name: "Milk" } })).status).toBeLessThan(300);
    expect((await requestWithKey(app, created.secret, "/api/v1/shopping-list")).status).toBe(200);
  });

  it("finds recipes for what you have with the recipes scope, and reads and changes the staples with the shopping scope", async () => {
    const { alice } = await setup();
    const recipesKey = await createKey(alice, { scopes: ["recipes:read"] });
    expect((await requestWithKey(app, recipesKey.secret, "/api/v1/cook?foods=egg")).status).toBe(200);
    expect((await requestWithKey(app, recipesKey.secret, "/api/v1/cook/suggestions")).status).toBe(200);
    expect((await requestWithKey(app, recipesKey.secret, "/api/v1/cook/similar?recipes=x")).status).toBe(200);
    expect((await requestWithKey(app, recipesKey.secret, "/api/v1/staples")).status).toBe(403);
    const shoppingRead = await createKey(alice, { scopes: ["shopping_list:read"] });
    expect((await requestWithKey(app, shoppingRead.secret, "/api/v1/cook?foods=egg")).status).toBe(403);
    expect((await requestWithKey(app, shoppingRead.secret, "/api/v1/cook/similar?recipes=x")).status).toBe(403);
    expect((await requestWithKey(app, shoppingRead.secret, "/api/v1/staples")).status).toBe(200);
    expect((await requestWithKey(app, shoppingRead.secret, "/api/v1/staples", { method: "PUT", body: { foodIds: ["salt"] } })).status).toBe(403);
    const shoppingWrite = await createKey(alice, { scopes: ["shopping_list:read", "shopping_list:write"] });
    const saved = await requestWithKey(app, shoppingWrite.secret, "/api/v1/staples", { method: "PUT", body: { foodIds: ["salt"] } });
    expect(saved.status).toBe(200);
    expect(await jsonOf(saved)).toEqual({ foodIds: ["salt"], household: false });
  });

  it("answers 401 for unknown keys and does not fall back to the session cookie", async () => {
    const { alice } = await setup();
    expect((await requestWithKey(app, "risu_nonsense", "/api/v1/recipes")).status).toBe(401);
    const response = await request(app, "/api/v1/recipes", { cookie: alice.cookie, headers: { authorization: "Bearer risu_nonsense" } });
    expect(response.status).toBe(401);
  });

  it("ignores bearer tokens that are not ours", async () => {
    const { alice } = await setup();
    const response = await request(app, "/api/v1/me", { cookie: alice.cookie, headers: { authorization: "Bearer something-else" } });
    expect(response.status).toBe(200);
  });

  it("does not work on the Better Auth routes", async () => {
    const { alice } = await setup();
    const created = await createKey(alice, { scopes: userScopes });
    const response = await requestWithKey(app, created.secret, "/api/auth/get-session");
    expect(await response.json()).toBeNull();
    expect((await requestWithKey(app, created.secret, "/api/auth/change-password", { body: { currentPassword: "a", newPassword: "bbbbbbbbbb" } })).status).toBe(401);
  });

  it("stops working after expiry", async () => {
    const { alice } = await setup();
    const created = await createKey(alice);
    test.ctx.db.update(apiKeys).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(apiKeys.id, created.key.id)).run();
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(401);
  });

  it("stops working for banned users and works again when the ban ends", async () => {
    const { alice } = await setup();
    const created = await createKey(alice);
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, alice.id)).run();
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(403);
    test.ctx.db.update(userTable).set({ banned: true, banExpires: new Date(Date.now() - 1000) }).where(eq(userTable.id, alice.id)).run();
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(200);
  });

  it("is gone with the account", async () => {
    const { alice } = await setup();
    const created = await createKey(alice);
    await deleteAccount(test.ctx, alice.id);
    expect(test.ctx.db.select().from(apiKeys).all()).toHaveLength(0);
    expect((await requestWithKey(app, created.secret, "/api/v1/recipes")).status).toBe(401);
  });
});

describe("api.enabled off", () => {
  it("refuses valid keys with 401 and hides key management, while the web app keeps working", async () => {
    test.cleanup();
    test = createTestContext({ RISU_API_ENABLED: "false" });
    app = createApp(test.ctx);
    const { alice } = await setup();
    // Made before the admin switched keys off
    const created = createApiKey(test.ctx.db, alice.id, { name: "Script", scopes: ["recipes:read"] });
    const response = await requestWithKey(app, created.secret, "/api/v1/recipes");
    expect(response.status).toBe(401);
    expect(await jsonOf(response)).toMatchObject({ error: "unauthorized", message: "API keys are turned off on this server" });
    expect((await request(app, "/api/v1/api-keys", { body: { name: "Script", scopes: ["recipes:read"] }, cookie: alice.cookie })).status).toBe(404);
    expect((await request(app, "/api/v1/api-keys", { cookie: alice.cookie })).status).toBe(404);
    expect((await request(app, `/api/v1/api-keys/${created.key.id}`, { method: "DELETE", cookie: alice.cookie })).status).toBe(404);
    expect((await request(app, "/api/v1/recipes?scope=mine", { cookie: alice.cookie })).status).toBe(200);
  });

  it("tells the web app which of the API features are on", async () => {
    expect(await jsonOf(await request(app, "/api/v1/instance"))).toMatchObject({ apiEnabled: true, mcpEnabled: true, webhooksEnabled: true });
    test.cleanup();
    test = createTestContext({ RISU_API_ENABLED: "false", RISU_MCP_ENABLED: "false", RISU_WEBHOOKS_ENABLED: "false" });
    app = createApp(test.ctx);
    expect(await jsonOf(await request(app, "/api/v1/instance"))).toMatchObject({ apiEnabled: false, mcpEnabled: false, webhooksEnabled: false });
  });

  it("also refuses an admin's key on MCP and in the admin area", async () => {
    test.cleanup();
    test = createTestContext({ RISU_API_ENABLED: "false" });
    app = createApp(test.ctx);
    const { admin } = await setup();
    const created = createApiKey(test.ctx.db, admin.id, { name: "Script", scopes: [...allScopes] });
    for (const [method, path, body] of [["GET", "/api/v1/admin/users", undefined], ["GET", "/api/v1/household", undefined], ["POST", "/api/v1/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }]] as const) {
      const response = await requestWithKey(app, created.secret, path, { method, body });
      expect(response.status, `${method} ${path}`).toBe(401);
      expect(await jsonOf(response)).toMatchObject({ error: "unauthorized" });
    }
  });
});

describe("scopes", () => {
  it("denies writes with a read-only key and reads with a key for another resource", async () => {
    const { alice } = await setup();
    const readOnly = await createKey(alice, { scopes: ["recipes:read"] });
    const denied = await requestWithKey(app, readOnly.secret, "/api/v1/recipes", { body: { title: "Soup", language: "en" } });
    expect(denied.status).toBe(403);
    expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    expect((await requestWithKey(app, readOnly.secret, "/api/v1/shopping-list")).status).toBe(403);

    const writeOnly = await createKey(alice, { scopes: ["recipes:write"] });
    expect((await requestWithKey(app, writeOnly.secret, "/api/v1/recipes")).status).toBe(403);
    expect((await requestWithKey(app, writeOnly.secret, "/api/v1/recipes", { body: { title: "Soup", language: "en" } })).status).toBe(201);
  });

  it("gives sessions every scope", async () => {
    const { alice } = await setup();
    expect((await request(app, "/api/v1/shopping-list", { cookie: alice.cookie })).status).toBe(200);
    expect((await request(app, "/api/v1/recipes", { body: { title: "Soup", language: "en" }, cookie: alice.cookie })).status).toBe(201);
  });
});

describe("routes closed to keys", () => {
  // Every row has a body (undefined when none): bun reads a missing tuple element as a `done` callback
  const closed: [string, string, unknown][] = [
    ["GET", "/api/v1/api-keys", undefined],
    ["POST", "/api/v1/api-keys", { name: "x", scopes: ["recipes:read"] }],
    ["DELETE", "/api/v1/api-keys/some-id", undefined],
    ["POST", "/api/v1/me/delete", {}],
    ["GET", "/api/v1/me/export", undefined],
    ["POST", "/api/v1/admin/users/some-id/reset-link", {}],
    ["POST", "/api/v1/admin/users/some-id/verify-email", undefined],
    ["POST", "/api/v1/admin/users/some-id/turn-off-two-factor", undefined],
    ["POST", "/api/v1/me/password", { newPassword: "a brand new password" }],
    ["DELETE", "/api/v1/admin/users/some-id", undefined],
    ["GET", "/api/v1/admin/backups/backup.zip", undefined],
    ["DELETE", "/api/v1/admin/backups/backup.zip", undefined],
    ["POST", "/api/v1/admin/backups/backup.zip/restore", undefined],
    ["PATCH", "/api/v1/admin/backups/settings", { scheduled: false }],
    ["GET", "/api/v1/household/invites/lookup", undefined],
    ["POST", "/api/v1/household/invites/accept", { token: "x" }],
    ["GET", "/api/v1/webhooks", undefined],
    ["GET", "/api/v1/invites/lookup", undefined],
    ["GET", "/api/v1/setup", undefined],
    ["POST", "/api/v1/categories", { name: "x" }],
    ["DELETE", "/api/v1/labels/some-id", undefined],
    ["POST", "/api/v1/discover", {}],
    ["POST", "/api/v1/library", {}],
    ["GET", "/api/v1/meal-plan/calendar-feed", undefined],
    ["POST", "/api/v1/meal-plan/calendar-feed", undefined],
    ["DELETE", "/api/v1/meal-plan/calendar-feed", undefined],
    ["POST", "/api/v1/shared/some-token", {}],
  ];

  it.each(closed)("%s %s is 403 even for an admin's key with every scope", async (method, path, body) => {
    const { admin } = await setup();
    const created = await createKey(admin, { scopes: [...allScopes] });
    const response = await requestWithKey(app, created.secret, path, { method, body });
    expect(response.status).toBe(403);
    expect(await jsonOf(response)).toMatchObject({ error: "forbidden" });
  });

  it("opens household, notifications, profile and reports to keys with the matching scope", async () => {
    const { alice } = await setup();
    const full = await createKey(alice, { scopes: userScopes });
    expect((await requestWithKey(app, full.secret, "/api/v1/household")).status).toBe(200);
    expect((await requestWithKey(app, full.secret, "/api/v1/notifications")).status).toBe(200);
    expect((await requestWithKey(app, full.secret, "/api/v1/me/preferences", { method: "PATCH", body: { units: "metric" } })).status).toBe(200);
    const narrow = await createKey(alice, { scopes: ["household:read"] });
    expect((await requestWithKey(app, narrow.secret, "/api/v1/household")).status).toBe(200);
    for (const [method, path, body] of [["POST", "/api/v1/household", { name: "Home" }], ["GET", "/api/v1/notifications", undefined], ["PATCH", "/api/v1/me/profile", { displayName: "x" }], ["POST", "/api/v1/reports", { targetType: "recipe", targetId: "r1", reason: "spam" }]] as const) {
      const denied = await requestWithKey(app, narrow.secret, path, { method, body });
      expect(denied.status, `${method} ${path}`).toBe(403);
      expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    }
  });

  it("needs the share_links scopes for share links; the recipe scopes do not cover them", async () => {
    const { alice } = await setup();
    const recipes = await createKey(alice, { scopes: ["recipes:read", "recipes:write"] });
    const made = (await jsonOf(await requestWithKey(app, recipes.secret, "/api/v1/recipes", { body: { title: "Soup", language: "en" } }))) as { id: string };
    for (const [method, path] of [["POST", `/api/v1/recipes/${made.id}/share-links`], ["GET", `/api/v1/recipes/${made.id}/share-links`], ["GET", "/api/v1/me/share-links"]] as const) {
      const denied = await requestWithKey(app, recipes.secret, path, { method, body: method === "POST" ? {} : undefined });
      expect(denied.status, `${method} ${path}`).toBe(403);
      expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    }

    const reader = await createKey(alice, { scopes: ["share_links:read"] });
    expect((await requestWithKey(app, reader.secret, `/api/v1/recipes/${made.id}/share-links`, { body: {} })).status).toBe(403);
    const writer = await createKey(alice, { scopes: ["share_links:write"] });
    const created = await requestWithKey(app, writer.secret, `/api/v1/recipes/${made.id}/share-links`, { body: {} });
    expect(created.status).toBe(201);
    const { link, url } = (await jsonOf(created)) as { link: { id: string }; url: string };
    // The address opens the recipe on its own, so a key that may only read share links does not get it
    const readerMine = await requestWithKey(app, reader.secret, "/api/v1/me/share-links");
    expect(readerMine.status).toBe(200);
    expect(((await jsonOf(readerMine)) as { items: { url: string | null }[] }).items).toMatchObject([{ id: link.id, url: null }]);
    const readerList = await requestWithKey(app, reader.secret, `/api/v1/recipes/${made.id}/share-links`);
    expect(readerList.status).toBe(200);
    expect(((await jsonOf(readerList)) as { items: { url: string | null }[] }).items).toMatchObject([{ id: link.id, url: null }]);
    const both = await createKey(alice, { scopes: ["share_links:read", "share_links:write"] });
    expect(((await jsonOf(await requestWithKey(app, both.secret, "/api/v1/me/share-links"))) as { items: { url: string | null }[] }).items).toMatchObject([{ id: link.id, url }]);
    expect(((await jsonOf(await requestWithKey(app, both.secret, `/api/v1/recipes/${made.id}/share-links`))) as { items: { url: string | null }[] }).items).toMatchObject([{ id: link.id, url }]);
    expect((await requestWithKey(app, writer.secret, `/api/v1/recipes/${made.id}/share-links/${link.id}`, { method: "DELETE" })).status).toBe(204);
  });

  it("lets a key invite a named person to the household, but never makes an invite link", async () => {
    const { admin, alice } = await setup();
    const key = await createKey(alice, { scopes: ["household:write"] });
    expect((await requestWithKey(app, key.secret, "/api/v1/household", { body: { name: "Home" } })).status).toBe(201);
    const link = await requestWithKey(app, key.secret, "/api/v1/household/invites", { body: {} });
    expect(link.status).toBe(403);
    expect(await jsonOf(link)).toMatchObject({ error: "forbidden" });
    expect((await requestWithKey(app, key.secret, "/api/v1/household/invites", { body: { userId: admin.id } })).status).toBe(201);
    expect((await request(app, "/api/v1/household/invites", { body: {}, cookie: alice.cookie })).status).toBe(201);
  });

  it("opens the admin area to an admin's key with the admin scopes, and to nobody else", async () => {
    const { admin, alice } = await setup();
    const adminKey = await createKey(admin, { scopes: ["admin:read", "admin:write"] });
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/users")).status).toBe(200);
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/backups")).status).toBe(200);
    const withoutScope = await createKey(admin, { scopes: ["recipes:read"] });
    expect(await jsonOf(await requestWithKey(app, withoutScope.secret, "/api/v1/admin/users"))).toMatchObject({ error: "insufficient_scope" });
    const userKey = await createKey(alice, { scopes: ["recipes:read"] });
    expect((await requestWithKey(app, userKey.secret, "/api/v1/admin/users")).status).toBe(403);
  });

  it("stops an admin's key at the admin area once the admin is demoted", async () => {
    const { admin } = await setup();
    const adminKey = await createKey(admin, { scopes: ["admin:read", "admin:write", "recipes:read"] });
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/users")).status).toBe(200);
    test.ctx.db.update(userTable).set({ role: "user" }).where(eq(userTable.id, admin.id)).run();
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/users")).status).toBe(403);
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/overview")).status).toBe(403);
    // The rest of what the key allows keeps working
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/recipes")).status).toBe(200);
  });

  it("refuses changes to a key with admin:read only", async () => {
    const { admin, alice } = await setup();
    const readOnly = await createKey(admin, { scopes: ["admin:read"] });
    expect((await requestWithKey(app, readOnly.secret, "/api/v1/admin/users")).status).toBe(200);
    const denied = await requestWithKey(app, readOnly.secret, `/api/v1/admin/users/${alice.id}/ban`, { body: { reason: "Spam" } });
    expect(denied.status).toBe(403);
    expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, alice.id)).get()?.banned).toBeFalsy();
  });

  it("never lets a key change a role or make a sign-up invite, so a leaked key cannot make itself an admin", async () => {
    const { admin, alice } = await setup();
    const adminKey = await createKey(admin, { scopes: ["admin:read", "admin:write"] });
    const promoted = await requestWithKey(app, adminKey.secret, `/api/v1/admin/users/${alice.id}/role`, { method: "PUT", body: { role: "admin" } });
    expect(promoted.status).toBe(403);
    expect(await jsonOf(promoted)).toMatchObject({ error: "forbidden" });
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, alice.id)).get()?.role).toBe("user");
    const invite = await requestWithKey(app, adminKey.secret, "/api/v1/admin/invites", { body: {} });
    expect(invite.status).toBe(403);
    expect(await jsonOf(invite)).toMatchObject({ error: "forbidden" });
    expect((await requestWithKey(app, adminKey.secret, "/api/v1/admin/invites")).status).toBe(200);
    // The web app keeps both
    expect((await request(app, `/api/v1/admin/users/${alice.id}/role`, { method: "PUT", body: { role: "admin" }, cookie: admin.cookie })).status).toBe(200);
    expect((await request(app, "/api/v1/admin/invites", { body: {}, cookie: admin.cookie })).status).toBe(201);
  });

  it("does not let a key open the registration, which would hand out accounts like an invite", async () => {
    const { admin } = await setup();
    const adminKey = await createKey(admin, { scopes: ["admin:read", "admin:write"] });
    const refused = await requestWithKey(app, adminKey.secret, "/api/v1/admin/settings", { method: "PATCH", body: { registration: "open" } });
    expect(refused.status).toBe(403);
    expect(await jsonOf(refused)).toMatchObject({ error: "forbidden" });
    const settings = await requestWithKey(app, adminKey.secret, "/api/v1/admin/settings");
    expect(await jsonOf(settings)).not.toMatchObject({ registration: "open" });
    expect((await request(app, "/api/v1/admin/settings", { method: "PATCH", body: { registration: "open" }, cookie: admin.cookie })).status).toBe(200);
  });

  it("needs an expiry on keys with admin scopes", async () => {
    const { admin } = await setup();
    const refused = await request(app, "/api/v1/api-keys", { body: { name: "x", scopes: ["admin:read"] }, cookie: admin.cookie });
    expect(refused.status).toBe(400);
    expect(await jsonOf(refused)).toMatchObject({ error: "validation_failed", issues: [{ path: ["expiresAt"] }] });
  });

  it("lets an admin's key ban and unban without a browser session", async () => {
    const { admin, alice } = await setup();
    const adminKey = await createKey(admin, { scopes: ["admin:read", "admin:write"] });
    const banned = await requestWithKey(app, adminKey.secret, `/api/v1/admin/users/${alice.id}/ban`, { body: { reason: "Spam" } });
    expect(banned.status).toBe(200);
    expect(await jsonOf(banned)).toMatchObject({ id: alice.id, banned: true });
    expect((await request(app, "/api/v1/me", { cookie: alice.cookie })).status).toBe(401);
    const unbanned = await requestWithKey(app, adminKey.secret, `/api/v1/admin/users/${alice.id}/unban`, { body: {} });
    expect(await jsonOf(unbanned)).toMatchObject({ id: alice.id, banned: false });
  });

  it("lets any key read the instance and health, and /me with profile:read", async () => {
    const { alice } = await setup();
    const created = await createKey(alice);
    const refused = await requestWithKey(app, created.secret, "/api/v1/me");
    expect(refused.status).toBe(403);
    expect(await jsonOf(refused)).toMatchObject({ error: "insufficient_scope" });
    expect((await requestWithKey(app, created.secret, "/api/v1/instance")).status).toBe(200);
    expect((await requestWithKey(app, created.secret, "/api/v1/health")).status).toBe(200);
    const profile = await createKey(alice, { scopes: ["profile:read"] });
    const me = await requestWithKey(app, profile.secret, "/api/v1/me");
    expect(me.status).toBe(200);
    expect(await jsonOf(me)).toMatchObject({ user: { id: alice.id } });
  });
});

describe("discover, collections and the public pages", () => {
  it("lets a recipes key read Discover but not write to it, and refuses other scopes", async () => {
    const { alice } = await setup();
    const reader = await createKey(alice, { scopes: ["recipes:read"] });
    expect((await requestWithKey(app, reader.secret, "/api/v1/discover")).status).toBe(200);
    const other = await createKey(alice, { scopes: ["shopping_list:read"] });
    expect((await requestWithKey(app, reader.secret, "/api/v1/library")).status).toBe(200);
    expect((await requestWithKey(app, other.secret, "/api/v1/library")).status).toBe(403);
    const denied = await requestWithKey(app, other.secret, "/api/v1/discover");
    expect(denied.status).toBe(403);
    expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
  });

  it("covers collections with the recipes scopes, read and write apart", async () => {
    const { alice } = await setup();
    const reader = await createKey(alice, { scopes: ["recipes:read"] });
    expect((await requestWithKey(app, reader.secret, "/api/v1/collections")).status).toBe(200);
    const denied = await requestWithKey(app, reader.secret, "/api/v1/collections", { body: { name: "Dinners" } });
    expect(denied.status).toBe(403);
    expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    const writer = await createKey(alice, { scopes: ["recipes:write"] });
    expect((await requestWithKey(app, writer.secret, "/api/v1/collections", { body: { name: "Dinners" } })).status).toBe(201);
    expect((await requestWithKey(app, writer.secret, "/api/v1/collections")).status).toBe(403);
    const other = await createKey(alice, { scopes: ["meal_plan:read"] });
    expect((await requestWithKey(app, other.secret, "/api/v1/collections")).status).toBe(403);
  });

  it("answers the public pages for any valid key, whatever its scopes", async () => {
    const { alice } = await setup();
    const key = await createKey(alice, { scopes: ["shopping_list:read"] });
    expect((await requestWithKey(app, key.secret, "/api/v1/shared/unknown-token")).status).toBe(404);
    expect((await requestWithKey(app, key.secret, "/api/v1/calendar/unknown-token.ics")).status).toBe(404);
  });

  it("covers the meal plan with its own scopes", async () => {
    const { alice } = await setup();
    const reader = await createKey(alice, { scopes: ["meal_plan:read"] });
    expect((await requestWithKey(app, reader.secret, "/api/v1/meal-plan?from=2026-12-14&to=2026-12-20")).status).toBe(200);
    const recipesOnly = await createKey(alice, { scopes: ["recipes:read"] });
    expect((await requestWithKey(app, recipesOnly.secret, "/api/v1/meal-plan?from=2026-12-14&to=2026-12-20")).status).toBe(403);
  });

  it("lists the recipes that fit a slot only for a key that may read recipes as well", async () => {
    const { alice } = await setup();
    const { plan } = (await jsonOf(await request(app, "/api/v1/meal-plan?from=2026-12-14&to=2026-12-14", { cookie: alice.cookie }))) as { plan: { slots: { id: string }[] } };
    const path = `/api/v1/meal-plan/matches?date=2026-12-25&slotId=${plan.slots[0].id}`;
    for (const scopes of [["meal_plan:read"], ["recipes:read"]]) {
      const denied = await requestWithKey(app, (await createKey(alice, { scopes })).secret, path);
      expect(denied.status, scopes.join()).toBe(403);
      expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    }
    const allowed = await createKey(alice, { scopes: ["meal_plan:read", "recipes:read"] });
    expect((await requestWithKey(app, allowed.secret, path)).status).toBe(200);
  });

  it("needs the shopping list, meal plan and recipe scopes to put the meal plan on the shopping list", async () => {
    const { alice } = await setup();
    const range = { from: "2026-12-14", to: "2026-12-20" };
    // Without the recipe scope the list would hand over the ingredients of what is planned
    for (const scopes of [["meal_plan:read", "meal_plan:write", "recipes:read"], ["shopping_list:write", "recipes:read"], ["meal_plan:write", "shopping_list:read"], ["meal_plan:read", "shopping_list:write"]]) {
      const key = await createKey(alice, { scopes });
      const denied = await requestWithKey(app, key.secret, "/api/v1/meal-plan/shopping-list", { body: range });
      expect(denied.status).toBe(403);
      expect(await jsonOf(denied)).toMatchObject({ error: "insufficient_scope" });
    }
    const allowed = await createKey(alice, { scopes: ["meal_plan:read", "shopping_list:write", "recipes:read"] });
    expect((await requestWithKey(app, allowed.secret, "/api/v1/meal-plan/shopping-list", { body: range })).status).toBeLessThan(300);
  });
});

describe("live updates", () => {
  it("allows the stream read-only for keys with a read scope", async () => {
    const { alice } = await setup();
    const created = await createKey(alice, { scopes: ["shopping_list:read"] });
    const response = await requestWithKey(app, created.secret, "/api/v1/live");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    await response.body?.cancel();
  });

  it("refuses the stream to keys with write scopes only", async () => {
    const { alice } = await setup();
    const created = await createKey(alice, { scopes: ["recipes:write"] });
    expect((await requestWithKey(app, created.secret, "/api/v1/live")).status).toBe(403);
  });
});

describe("rate limit per key", () => {
  it("answers 429 over the configured limit, for that key only", async () => {
    test.cleanup();
    const perMinute = 5;
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true", RISU_AUTH_RATE_LIMIT_API_KEY_PER_MINUTE: String(perMinute) });
    app = createApp(test.ctx);
    const { alice } = await setup();
    const first = await createKey(alice);
    const second = await createKey(alice);

    for (let i = 0; i < perMinute; i++) {
      expect((await requestWithKey(app, first.secret, "/api/v1/recipes")).status).toBe(200);
    }
    const limited = await requestWithKey(app, first.secret, "/api/v1/recipes");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).not.toBeNull();
    expect((await requestWithKey(app, second.secret, "/api/v1/recipes")).status).toBe(200);
    // The user's session is not counted against the key
    expect((await request(app, "/api/v1/recipes", { cookie: alice.cookie })).status).toBe(200);
  });
});

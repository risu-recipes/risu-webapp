import type { TestUser, ToolResult } from "../../test/mcpHelpers";
import { afterEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../../app";
import { recipes, user as userTable } from "../../db/schema";
import { createTestUser, jsonOf, request } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { allScopes, expiryFor, recipeBody, useMcpTestApp } from "../../test/mcpHelpers";
import { restoreClock, tick } from "../../test/timing";
import { rateLimits } from "../auth/rateLimits";

afterEach(restoreClock);

const t = useMcpTestApp();

const adminTools = [
  "create_backup",
  "create_category",
  "create_label",
  "delete_category",
  "delete_label",
  "dismiss_report",
  "get_admin_overview",
  "get_instance_settings",
  "get_report",
  "list_admin_categories",
  "list_backups",
  "list_invites",
  "list_logs",
  "list_reports",
  "list_users",
  "make_reported_content_private",
  "resolve_report",
  "revoke_invite",
  "revoke_user_sessions",
  "suspend_reported_owner",
  "suspend_user",
  "unsuspend_user",
  "update_category",
  "update_instance_settings",
  "update_label",
];

/** A public recipe of `owner` that someone else reported; returns the id the report tools take */
async function reportedRecipe(secret: string, owner: TestUser) {
  const recipe = (await jsonOf(await request(t.app, "/api/v1/recipes", { body: recipeBody({ visibility: "public" }), cookie: owner.cookie }))) as { id: string };
  const reporter = await createTestUser(t.test.ctx);
  const filed = await request(t.app, "/api/v1/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "spam" }, cookie: reporter.cookie });
  expect(filed.status).toBe(201);
  const { items } = await t.toolData(secret, "list_reports");
  return { recipeId: recipe.id, reportId: items[0].id as string };
}

describe("access", () => {
  it("shows the admin tools to admins only", async () => {
    const { secret, admin } = await t.setup();
    expect((await t.toolNames(secret)).filter((name) => adminTools.includes(name))).toEqual([]);
    const adminSees = await t.toolNames(await t.createKey(admin, ["admin:read"]));
    expect(adminTools.filter((name) => !adminSees.includes(name))).toEqual([]);
  });

  it("refuses writes to an admin key without admin:write", async () => {
    const { admin } = await t.setup();
    const readOnly = await t.createKey(admin, ["admin:read"]);
    expect((await t.toolData(readOnly, "get_admin_overview")).users).toBe(2);
    expect(await t.toolError(readOnly, "create_label", { text: "Quick", color: "coral", icon: "flag" })).toContain("needs the admin:write scope");
  });

  it("refuses an admin who was demoted after creating the key", async () => {
    const { admin, secret } = await t.setupAdmin();
    t.test.ctx.db.update(userTable).set({ role: "user" }).where(eq(userTable.id, admin.id)).run();
    // The tools are not even registered for a normal user, so the SDK answers that it does not know them
    expect(await t.toolNames(secret)).not.toContain("get_admin_overview");
    expect(await t.toolError(secret, "get_admin_overview")).toContain("not found");
  });
});

describe("instance", () => {
  it("returns the overview", async () => {
    const { secret } = await t.setupAdmin();
    expect(await t.toolData(secret, "get_admin_overview")).toMatchObject({ users: 2, admins: 1, openInvites: 0, openReports: 0, recipes: 0, storageBytes: 0 });
  });

  it("reads and changes the settings", async () => {
    const { secret } = await t.setupAdmin();
    expect(await t.toolData(secret, "get_instance_settings")).toMatchObject({ registration: expect.any(String), smtp: { enabled: false } });
    const updated = await t.toolData(secret, "update_instance_settings", { instanceName: "Our kitchen", registration: "invite" });
    expect(updated).toMatchObject({ instanceName: "Our kitchen", registration: "invite" });
    expect(await t.toolError(secret, "update_instance_settings", {})).toContain("Send at least one setting");
  });
});

describe("invites", () => {
  it("lists and revokes invites, but never makes one", async () => {
    const { secret, admin } = await t.setupAdmin();
    expect(await t.toolNames(secret)).not.toContain("create_invite");
    const created = (await jsonOf(await request(t.app, "/api/v1/admin/invites", { body: { email: "nina@example.com" }, cookie: admin.cookie }))) as { id: string };
    expect((await t.toolData(secret, "list_invites", { status: "open" })).items).toHaveLength(1);
    expect(await t.toolData(secret, "revoke_invite", { id: created.id })).toMatchObject({ status: "revoked" });
    expect(await t.toolError(secret, "revoke_invite", { id: created.id })).toBe("This invite is already revoked");
    expect(await t.toolError(secret, "revoke_invite", { id: "nope" })).toBe("Invite not found");
  });
});

describe("users", () => {
  it("lists and searches users", async () => {
    const { secret, alice } = await t.setupAdmin();
    expect((await t.toolData(secret, "list_users")).total).toBe(2);
    const found = await t.toolData(secret, "list_users", { q: alice.email });
    expect(found.items.map((user: { id: string }) => user.id)).toEqual([alice.id]);
  });

  it("keeps the same checks as the REST endpoints", async () => {
    const { secret, admin } = await t.setupAdmin();
    expect(await t.toolError(secret, "suspend_user", { id: admin.id })).toBe("You cannot ban your own account");
    expect(await t.toolError(secret, "unsuspend_user", { id: "nope" })).toBe("User not found");
    expect(await t.toolError(secret, "revoke_user_sessions", { id: "nope" })).toBe("User not found");
  });

  it("cannot change a user's role", async () => {
    const { secret } = await t.setupAdmin();
    expect(await t.toolNames(secret)).not.toContain("set_user_role");
  });

  it("suspends a user, lifts it and signs them out", async () => {
    const { secret, alice } = await t.setupAdmin();
    expect(await t.toolData(secret, "suspend_user", { id: alice.id, reason: "Spam" })).toMatchObject({ banned: true, banReason: "Spam" });
    expect(await t.toolData(secret, "unsuspend_user", { id: alice.id })).toMatchObject({ banned: false });
    expect(await t.toolData(secret, "revoke_user_sessions", { id: alice.id })).toEqual({ id: alice.id });
  });

  it("logs each change with the admin and the id it acted on, and no reads", async () => {
    const { secret, admin, alice } = await t.setupAdmin();
    t.test.logs.length = 0;
    await t.toolData(secret, "list_users");
    await t.toolData(secret, "suspend_user", { id: alice.id, reason: "Spam" });
    expect(t.test.logs.filter((entry) => entry.area === "admin")).toEqual([
      expect.objectContaining({ level: "info", message: "Admin action via MCP: suspend_user", fields: { tool: "suspend_user", actorId: admin.id, targetId: alice.id } }),
    ]);
  });
});

describe("logs", () => {
  it("lists recent entries with filters, redacted, for admin:read", async () => {
    const { admin } = await t.setup();
    const reader = await t.createKey(admin, ["admin:read"]);
    t.test.ctx.log.warn("webhooks", "Webhook delivery failed", { status: 500, token: "abc" });
    const page = await t.toolData(reader, "list_logs", { area: "webhooks", minLevel: "warn" });
    expect(page).toMatchObject({ total: 1, page: 1 });
    expect(page.items[0]).toMatchObject({ level: "warn", area: "webhooks", message: "Webhook delivery failed", fields: { status: 500, token: "[redacted]" } });
  });
});

describe("categories", () => {
  it("creates, lists, updates and deletes a category", async () => {
    const { secret } = await t.setupAdmin();
    const created = await t.toolData(secret, "create_category", { name: "Soups" });
    expect(created).toMatchObject({ name: "Soups", icon: "pot", tint: null, recipeCount: 0 });
    const listed = await t.toolData(secret, "list_admin_categories");
    expect(listed.items.some((category: { id: string }) => category.id === created.id)).toBe(true);
    expect(await t.toolData(secret, "update_category", { id: created.id, tint: "dinner" })).toMatchObject({ name: "Soups", tint: "dinner" });
    expect(await t.toolError(secret, "update_category", { id: created.id })).toContain("Send at least one field");
    expect(await t.toolData(secret, "delete_category", { id: created.id })).toEqual({ affectedRecipes: 0 });
  });
});

describe("labels", () => {
  it("creates, updates and deletes labels, listed by text", async () => {
    const { secret } = await t.setupAdmin();
    const created = await t.toolData(secret, "create_label", { text: "Quick", color: "coral", icon: "flag" });
    expect(await t.toolData(secret, "update_label", { id: created.id, text: "Fast" })).toMatchObject({ text: "Fast", color: "coral" });
    const texts = (await t.toolData(secret, "list_labels")).items.map((label: { text: string }) => label.text);
    expect(texts).toEqual(["Fast", "Needs work", "New", "To try", "Verified"]);
    expect(await t.toolData(secret, "delete_label", { id: created.id })).toEqual({ id: created.id });
  });
});

describe("reports", () => {
  it("lists a report and shows its details", async () => {
    const { secret, alice } = await t.setupAdmin();
    const { recipeId, reportId } = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "get_report", { id: reportId })).toMatchObject({ targetType: "recipe", targetId: recipeId, status: "open" });
  });

  it("dismisses and resolves reports", async () => {
    const { secret, alice } = await t.setupAdmin();
    const first = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "dismiss_report", { id: first.reportId, note: "Fine" })).toMatchObject({ status: "dismissed", resolution: "dismissed" });
    const second = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "resolve_report", { id: second.reportId })).toMatchObject({ status: "resolved", resolution: "resolved" });
  });

  it("makes the reported recipe private", async () => {
    const { secret, alice } = await t.setupAdmin();
    const { recipeId, reportId } = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "make_reported_content_private", { id: reportId })).toMatchObject({ resolution: "made_private" });
    expect(t.test.ctx.db.select().from(recipes).where(eq(recipes.id, recipeId)).get()?.visibility).toBe("private");
  });

  it("does not suspend when there is nobody to suspend", async () => {
    const { secret, alice } = await t.setupAdmin();
    const { recipeId, reportId } = await reportedRecipe(secret, alice);
    t.test.ctx.db.delete(recipes).where(eq(recipes.id, recipeId)).run();
    expect(await t.toolError(secret, "suspend_reported_owner", { id: reportId })).toBe("There is no active owner to suspend");
  });

  // Goes through Better Auth's ban endpoint like suspend_user, see above
  it("suspends the owner of the reported recipe", async () => {
    const { secret, alice } = await t.setupAdmin();
    const { reportId } = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "suspend_reported_owner", { id: reportId })).toMatchObject({ resolution: "owner_suspended" });
  });
});

describe("backups", () => {
  it("creates and lists backups", async () => {
    const { secret } = await t.setupAdmin();
    const backup = await t.toolData(secret, "create_backup");
    expect(backup).toMatchObject({ kind: "manual", name: expect.stringMatching(/^backup-.+\.db$/) });
    expect((await t.toolData(secret, "list_backups")).items).toEqual([backup]);
  });

  it("limits how many backups an admin creates when rate limiting is on", async () => {
    // The shared test app keeps rate limiting off, so this one gets its own
    const limited = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    try {
      const app = createApp(limited.ctx);
      const admin = await createTestUser(limited.ctx);
      const { secret } = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "MCP", scopes: allScopes, expiresAt: expiryFor(allScopes) }, cookie: admin.cookie }));
      const createBackup = async (): Promise<ToolResult> => {
        const body = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "create_backup", arguments: {} } };
        return (await jsonOf(await request(app, "/api/v1/mcp", { body, headers: { accept: "application/json, text/event-stream", authorization: `Bearer ${secret}` } }))).result;
      };
      for (let index = 0; index < rateLimits.backupCreate.max; index++) {
        expect((await createBackup()).isError).toBeUndefined();
        // Distinct timestamps, so no backup trips over a file of the same millisecond
        tick(10);
      }
      expect((await createBackup()).content[0]?.text).toMatch(/^Too many requests, try again later \(retry after \d+ seconds\)$/);
    } finally {
      limited.cleanup();
    }
  });
});

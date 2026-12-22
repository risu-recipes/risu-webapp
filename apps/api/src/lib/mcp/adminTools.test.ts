import type { TestUser } from "../../test/mcpHelpers";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { createTestUser, jsonOf, request } from "../../test/authHelpers";
import { recipeBody, useMcpTestApp } from "../../test/mcpHelpers";

const t = useMcpTestApp();

const adminTools = [
  "add_food_spelling",
  "create_food",
  "dismiss_report",
  "get_admin_overview",
  "get_report",
  "list_reports",
  "list_unmatched_food_names",
  "make_reported_content_private",
  "resolve_report",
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
    expect(await t.toolError(readOnly, "dismiss_report", { id: "nope" })).toContain("needs the admin:write scope");
  });

  it("refuses an admin who was demoted after creating the key", async () => {
    const { admin, secret } = await t.setupAdmin();
    t.test.ctx.db.update(userTable).set({ role: "user" }).where(eq(userTable.id, admin.id)).run();
    // The tools are not even registered for a normal user, so the SDK answers that it does not know them
    expect(await t.toolNames(secret)).not.toContain("get_admin_overview");
    expect(await t.toolError(secret, "get_admin_overview")).toContain("not found");
  });
});

describe("overview", () => {
  it("returns the overview", async () => {
    const { secret } = await t.setupAdmin();
    expect(await t.toolData(secret, "get_admin_overview")).toMatchObject({ users: 2, admins: 1, openInvites: 0, openReports: 0, recipes: 0, storageBytes: 0 });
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

  it("has no tool that suspends, changes roles or makes invites", async () => {
    const { secret } = await t.setupAdmin();
    const names = await t.toolNames(secret);
    for (const gone of ["suspend_user", "suspend_reported_owner", "set_user_role", "create_invite", "create_backup", "update_instance_settings"]) expect(names).not.toContain(gone);
  });

  it("logs each change with the admin and the id it acted on, and no reads", async () => {
    const { secret, admin, alice } = await t.setupAdmin();
    const { reportId } = await reportedRecipe(secret, alice);
    t.test.logs.length = 0;
    await t.toolData(secret, "list_reports");
    await t.toolData(secret, "dismiss_report", { id: reportId });
    expect(t.test.logs.filter((entry) => entry.area === "admin")).toEqual([
      expect.objectContaining({ level: "info", message: "Admin action via MCP: dismiss_report", fields: { tool: "dismiss_report", actorId: admin.id, targetId: reportId } }),
    ]);
  });

  it("makes the reported recipe private", async () => {
    const { secret, alice } = await t.setupAdmin();
    const { recipeId, reportId } = await reportedRecipe(secret, alice);
    expect(await t.toolData(secret, "make_reported_content_private", { id: reportId })).toMatchObject({ resolution: "made_private" });
    expect(t.test.ctx.db.select().from(recipes).where(eq(recipes.id, recipeId)).get()?.visibility).toBe("private");
  });
});

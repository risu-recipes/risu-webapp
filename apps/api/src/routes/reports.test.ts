import type { Page } from "@risu/shared/page";
import type { AdminReportDetail, AdminReportGroup } from "@risu/shared/report";
import type { TestUser } from "../test/authHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { notifications, recipes, reports, shareLinks, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { rateLimits } from "../lib/http/rateLimits";
import { call, createPublicRecipe, createRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const anna = await createTestUser(test.ctx);
  const ben = await createTestUser(test.ctx);
  return { admin, owner, anna, ben };
}

const report = (user: TestUser | undefined, targetId: string, extra: Record<string, unknown> = {}) =>
  call(app, user, "/reports", { body: { targetType: "recipe", targetId, reason: "spam", ...extra } });

/** Reports filed within one millisecond tie; this gives them distinct times in the order they were filed */
function spaceOut(): void {
  test.ctx.db.select().from(reports).all().forEach((row, index) => {
    test.ctx.db.update(reports).set({ createdAt: new Date(Date.now() - 100_000 + index * 1000) }).where(eq(reports.id, row.id)).run();
  });
}

async function openList(admin: TestUser, query = ""): Promise<Page<AdminReportGroup>> {
  const response = await call(app, admin, `/admin/reports${query}`);
  expect(response.status).toBe(200);
  return jsonOf(response);
}

describe("POST /reports", () => {
  it("files a report on someone else's public recipe and tells the reporter nothing else", async () => {
    const { owner, anna } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    const response = await report(anna, recipe.id, { reason: "copyright", note: "  from a book " });
    expect(response.status).toBe(201);
    const body = await jsonOf(response);
    expect(Object.keys(body).toSorted()).toEqual(["createdAt", "id"]);
    const row = test.ctx.db.select().from(reports).where(eq(reports.id, body.id)).get()!;
    expect(row).toMatchObject({ reporterId: anna.id, targetType: "recipe", targetId: recipe.id, targetTitle: "Plum cake", targetOwnerId: owner.id, reason: "copyright", note: "from a book", status: "open" });
  });

  it("reports a profile", async () => {
    const { owner, anna } = await setup();
    const response = await call(app, anna, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "offensive" } });
    expect(response.status).toBe(201);
    expect(test.ctx.db.select().from(reports).get()).toMatchObject({ targetType: "user", targetId: owner.id, targetOwnerId: owner.id });
  });

  it("answers 401 to visitors and 403 to banned users", async () => {
    const { owner } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    expect((await report(undefined, recipe.id)).status).toBe(401);
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await report(banned, recipe.id)).status).toBe(403);
  });

  it("does not accept your own recipe or profile", async () => {
    const { owner } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    expect((await report(owner, recipe.id)).status).toBe(400);
    expect((await call(app, owner, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "spam" } })).status).toBe(400);
  });

  it("answers 404 for recipes the reporter cannot see and 400 for readable ones that are not public", async () => {
    const { owner, anna } = await setup();
    const hidden = await createRecipe(app, owner, { title: "Secret", visibility: "private" });
    expect((await report(anna, hidden.id)).status).toBe(404);
    expect((await report(anna, "missing")).status).toBe(404);
    expect(test.ctx.db.select().from(reports).all()).toHaveLength(0);
    const mine = await createRecipe(app, anna, { title: "Mine", visibility: "private" });
    expect((await report(anna, mine.id)).status).toBe(400);
  });

  it("answers 404 for unknown, banned and deleted profiles", async () => {
    const { owner, anna } = await setup();
    const reportUser = (id: string) => call(app, anna, "/reports", { body: { targetType: "user", targetId: id, reason: "spam" } });
    expect((await reportUser("missing")).status).toBe(404);
    expect((await reportUser("deleted-user")).status).toBe(404);
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    expect((await reportUser(owner.id)).status).toBe(404);
  });

  it("rejects an unknown reason", async () => {
    const { anna } = await setup();
    expect((await call(app, anna, "/reports", { body: { targetType: "recipe", targetId: "r1", reason: "boring" } })).status).toBe(400);
  });

  it("allows one open report per reporter and target (409), others and later reports are fine", async () => {
    const { admin, owner, anna, ben } = await setup();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    expect((await report(anna, recipe.id)).status).toBe(201);
    const again = await report(anna, recipe.id);
    expect(again.status).toBe(409);
    expect((await jsonOf(again)).error).toBe("conflict");
    expect((await report(ben, recipe.id)).status).toBe(201);
    const id = (await openList(admin)).items[0]!.id;
    expect((await call(app, admin, `/admin/reports/${id}/dismiss`, { body: {} })).status).toBe(200);
    expect((await report(anna, recipe.id)).status).toBe(201);
  });

  it("limits how many reports one user files", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { owner, anna } = await setup();
    const responses: Response[] = [];
    for (let index = 0; index <= rateLimits.report.max; index++) {
      responses.push(await report(anna, (await createPublicRecipe(app, owner, `Recipe ${index}`)).id));
    }
    expect(responses.slice(0, -1).every((response) => response.status === 201)).toBe(true);
    expect(responses.at(-1)!.status).toBe(429);
    expect(Number(responses.at(-1)!.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("GET /admin/reports", () => {
  it("groups the open reports by target with a count, newest first, and pages", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    const curry = await createPublicRecipe(app, owner, "Green curry");
    const pho = await createPublicRecipe(app, owner, "Pho");
    await report(anna, plum.id, { reason: "copyright" });
    await report(ben, plum.id, { reason: "spam" });
    await report(anna, curry.id);
    await call(app, anna, "/reports", { body: { targetType: "user", targetId: ben.id, reason: "offensive" } });
    await report(ben, pho.id);
    spaceOut();
    const all = await openList(admin);
    expect(all.total).toBe(4);
    expect(all.items.map((item) => item.title)).toEqual(["Pho", expect.any(String), "Green curry", "Plum cake"]);
    const plumGroup = all.items.find((item) => item.targetId === plum.id)!;
    expect(plumGroup).toMatchObject({ targetType: "recipe", count: 2, status: "open", available: true, owner: { id: owner.id } });
    expect(plumGroup.reasons.toSorted()).toEqual(["copyright", "spam"]);
    const paged = await openList(admin, "?pageSize=3&page=2");
    expect(paged).toMatchObject({ total: 4, page: 2, pageSize: 3 });
    expect(paged.items.map((item) => item.title)).toEqual(["Plum cake"]);
  });

  it("filters by status and keeps closed reports out of the open tab", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    const curry = await createPublicRecipe(app, owner, "Green curry");
    await report(anna, plum.id);
    await report(ben, curry.id);
    const plumId = (await openList(admin)).items.find((item) => item.targetId === plum.id)!.id;
    const curryId = (await openList(admin)).items.find((item) => item.targetId === curry.id)!.id;
    await call(app, admin, `/admin/reports/${plumId}/dismiss`, { method: "POST" });
    await call(app, admin, `/admin/reports/${curryId}/resolve`, { method: "POST" });
    expect((await openList(admin)).items).toHaveLength(0);
    expect((await openList(admin, "?status=dismissed")).items.map((item) => item.title)).toEqual(["Plum cake"]);
    expect((await openList(admin, "?status=resolved")).items.map((item) => item.title)).toEqual(["Green curry"]);
    expect((await openList(admin, "?status=closed")).total).toBe(2);
    expect((await call(app, admin, "/admin/reports?status=pending")).status).toBe(400);
  });

  it("lists resolved and dismissed reports of one target as separate rows that match their detail", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    await report(ben, plum.id);
    await call(app, admin, `/admin/reports/${(await openList(admin)).items[0]!.id}/dismiss`, { method: "POST" });
    await report(anna, plum.id, { reason: "copyright" });
    await call(app, admin, `/admin/reports/${(await openList(admin)).items[0]!.id}/resolve`, { method: "POST" });
    spaceOut();
    const closed = await openList(admin, "?status=closed");
    expect(closed.total).toBe(2);
    expect(closed.items.map((item) => [item.status, item.count])).toEqual([["resolved", 1], ["dismissed", 2]]);
    for (const item of closed.items) {
      const detail: AdminReportDetail = await jsonOf(await call(app, admin, `/admin/reports/${item.id}`));
      expect(detail.reports).toHaveLength(item.count);
      expect(detail.count).toBe(item.count);
    }
  });

  it("shows the detail with every reporter, which only admins see", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id, { note: "copied" });
    await report(ben, plum.id);
    const id = (await openList(admin)).items[0]!.id;
    const detail: AdminReportDetail = await jsonOf(await call(app, admin, `/admin/reports/${id}`));
    expect(detail.reports.map((entry) => entry.reporter?.id).toSorted()).toEqual([anna.id, ben.id].toSorted());
    expect(detail.reports.find((entry) => entry.reporter?.id === anna.id)?.note).toBe("copied");
    expect(detail.resolution).toBeNull();
    expect((await call(app, admin, "/admin/reports/missing")).status).toBe(404);
    expect((await call(app, owner, `/admin/reports/${id}`)).status).toBe(403);
  });
});

async function createCollection(user: TestUser, name: string, visibility = "public"): Promise<{ id: string }> {
  const response = await call(app, user, "/collections", { body: { name, visibility } });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const reportCollection = (user: TestUser | undefined, targetId: string) => call(app, user, "/reports", { body: { targetType: "collection", targetId, reason: "spam" } });

describe("reporting collections", () => {
  it("files a report on a public collection of someone else, listed with its name and owner", async () => {
    const { admin, owner, anna } = await setup();
    const collection = await createCollection(owner, "Weeknights");
    expect((await reportCollection(anna, collection.id)).status).toBe(201);
    expect((await openList(admin)).items[0]).toMatchObject({ targetType: "collection", targetId: collection.id, title: "Weeknights", available: true, owner: { id: owner.id } });
  });

  it("answers 404 for collections the reporter cannot see and 400 for their own", async () => {
    const { owner, anna } = await setup();
    const hidden = await createCollection(owner, "Secret", "private");
    expect((await reportCollection(anna, hidden.id)).status).toBe(404);
    expect((await reportCollection(anna, "missing")).status).toBe(404);
    const mine = await createCollection(anna, "Mine");
    expect((await reportCollection(anna, mine.id)).status).toBe(400);
    expect(test.ctx.db.select().from(reports).all()).toHaveLength(0);
  });

  it("make-private hides the collection and closes the reports", async () => {
    const { admin, owner, anna } = await setup();
    const collection = await createCollection(owner, "Weeknights");
    await reportCollection(anna, collection.id);
    const id = (await openList(admin)).items[0]!.id;
    const response = await call(app, admin, `/admin/reports/${id}/make-private`, { method: "POST" });
    expect(await jsonOf(response)).toMatchObject({ status: "resolved", resolution: "made_private", available: false });
    expect((await call(app, anna, `/collections/${collection.id}`)).status).toBe(404);
    expect((await call(app, owner, `/collections/${collection.id}`)).status).toBe(200);
    expect((await call(app, admin, `/admin/reports/${id}/make-private`, { method: "POST" })).status).toBe(409);
  });

  it("suspend-owner bans the owner of a reported collection", async () => {
    const { admin, owner, anna } = await setup();
    const collection = await createCollection(owner, "Weeknights");
    await reportCollection(anna, collection.id);
    const id = (await openList(admin)).items[0]!.id;
    expect((await call(app, admin, `/admin/reports/${id}/suspend-owner`, { method: "POST" })).status).toBe(200);
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).get()?.banned).toBe(true);
  });

  it("stays open while the owner keeps the collection private, and closes when they delete it", async () => {
    const { admin, owner, anna, ben } = await setup();
    const weeknights = await createCollection(owner, "Weeknights");
    const brunch = await createCollection(owner, "Brunch");
    await reportCollection(anna, weeknights.id);
    await reportCollection(ben, brunch.id);
    expect((await call(app, owner, `/collections/${weeknights.id}`, { method: "PATCH", body: { visibility: "private" } })).status).toBe(200);
    expect((await call(app, owner, `/collections/${brunch.id}`, { method: "DELETE" })).status).toBe(204);
    // A rename while private stays the owner's
    expect((await call(app, owner, `/collections/${weeknights.id}`, { method: "PATCH", body: { name: "Secret plans" } })).status).toBe(200);
    expect((await openList(admin)).items).toMatchObject([{ targetId: weeknights.id, title: "Weeknights", available: false, status: "open" }]);
    expect((await openList(admin, "?status=resolved")).items).toMatchObject([{ targetId: brunch.id, title: "Brunch", available: false }]);
    // Only the reporter of the deleted one hears about it
    expect(test.ctx.db.select({ userId: notifications.userId }).from(notifications).where(eq(notifications.kind, "report_resolved")).all()).toEqual([{ userId: ben.id }]);
    expect((await call(app, owner, `/collections/${weeknights.id}`, { method: "PATCH", body: { visibility: "public" } })).status).toBe(200);
    expect((await openList(admin)).items).toMatchObject([{ targetId: weeknights.id, title: "Secret plans", available: true }]);
  });

  it("closes reports on the collections of a deleted account", async () => {
    const { admin, owner, anna } = await setup();
    const collection = await createCollection(owner, "Weeknights");
    await reportCollection(anna, collection.id);
    await deleteAccount(test.ctx, owner.id);
    expect((await openList(admin)).total).toBe(0);
    expect((await openList(admin, "?status=resolved")).items[0]).toMatchObject({ title: "Weeknights", available: false });
  });
});

describe("admin actions", () => {
  async function reported() {
    const people = await setup();
    const recipe = await createPublicRecipe(app, people.owner, "Plum cake");
    await report(people.anna, recipe.id);
    await report(people.ben, recipe.id);
    const group = (await openList(people.admin)).items[0]!;
    return { ...people, recipe, id: group.id };
  }

  it("dismiss closes every open report of the target and records who and when", async () => {
    const { admin, recipe, id } = await reported();
    const response = await call(app, admin, `/admin/reports/${id}/dismiss`, { body: { note: "fine" } });
    expect(response.status).toBe(200);
    const detail: AdminReportDetail = await jsonOf(response);
    expect(detail).toMatchObject({ status: "dismissed", resolution: "dismissed", resolutionNote: "fine", resolvedBy: { id: admin.id }, count: 2 });
    expect(new Date(detail.resolvedAt!).getTime()).toBeGreaterThan(Date.now() - 5000);
    expect(test.ctx.db.select().from(reports).all().every((row) => row.status === "dismissed" && row.resolvedBy === admin.id)).toBe(true);
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, recipe.id)).get()?.visibility).toBe("public");
    expect((await openList(admin)).total).toBe(0);
  });

  it("resolve closes the reports without touching the recipe", async () => {
    const { admin, id } = await reported();
    const detail: AdminReportDetail = await jsonOf(await call(app, admin, `/admin/reports/${id}/resolve`, { method: "POST" }));
    expect(detail).toMatchObject({ status: "resolved", resolution: "resolved", resolvedBy: { id: admin.id } });
  });

  it("make-private hides the recipe from others and closes the reports", async () => {
    const { admin, anna, owner, recipe, id } = await reported();
    const response = await call(app, admin, `/admin/reports/${id}/make-private`, { method: "POST" });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toMatchObject({ status: "resolved", resolution: "made_private", available: false });
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, recipe.id)).get()?.visibility).toBe("private");
    expect((await call(app, anna, `/recipes/${recipe.id}`)).status).toBe(404);
    expect((await call(app, owner, `/recipes/${recipe.id}`)).status).toBe(200);
  });

  it("make-private stops the recipe's share links", async () => {
    const { admin, owner, recipe, id } = await reported();
    const created = await jsonOf(await call(app, owner, `/recipes/${recipe.id}/share-links`, { body: {} }));
    expect((await call(app, undefined, `/shared/${created.token}`)).status).toBe(200);
    expect((await call(app, admin, `/admin/reports/${id}/make-private`, { method: "POST" })).status).toBe(200);
    expect((await call(app, undefined, `/shared/${created.token}`)).status).toBe(404);
    expect((await jsonOf(await call(app, owner, `/recipes/${recipe.id}/share-links`))).items).toEqual([]);
    expect(test.ctx.db.select({ token: shareLinks.token }).from(shareLinks).all()).toEqual([{ token: null }]);
  });

  it("make-private refuses profile reports", async () => {
    const { admin, owner, anna } = await setup();
    await call(app, anna, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "spam" } });
    const id = (await openList(admin)).items[0]!.id;
    expect((await call(app, admin, `/admin/reports/${id}/make-private`, { method: "POST" })).status).toBe(400);
  });

  it("suspend-owner bans the owner of a reported recipe, keeping the admins' note away from them", async () => {
    const { admin, owner, id } = await reported();
    const note = "Same address as an earlier spammer, reported by Anna";
    const response = await call(app, admin, `/admin/reports/${id}/suspend-owner`, { body: { note } });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toMatchObject({ status: "resolved", resolution: "owner_suspended", resolutionNote: note, resolvedBy: { id: admin.id } });
    // The login page shows the ban reason to the banned person, so the note must not become it
    const row = test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).get()!;
    expect(row).toMatchObject({ banned: true, banReason: null });
    // Banning ends the owner's sessions
    expect((await call(app, owner, "/recipes")).status).toBe(401);
  });

  it("suspend-owner does not hit the household manager who inherited the recipe from the reported person", async () => {
    const { admin, owner, anna, ben } = await setup();
    createHousehold(test.ctx, [{ id: ben.id }, { id: owner.id }]);
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, recipe.id);
    // Hiding the recipe keeps the report open; leaving then hands the recipe to the manager
    await updateRecipe(app, owner, recipe, { visibility: "household" });
    await deleteAccount(test.ctx, owner.id);
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, recipe.id)).get()).toMatchObject({ ownerId: ben.id });
    const [entry] = (await openList(admin)).items;
    expect(entry!.owner).toMatchObject({ id: "deleted-user", displayName: "Deleted user" });
    const response = await call(app, admin, `/admin/reports/${entry!.id}/suspend-owner`, { method: "POST" });
    expect(response.status).toBe(409);
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, ben.id)).get()).toMatchObject({ banned: false });
  });

  it("suspend-owner closes every open report about the owner and their content, and no one else's", async () => {
    const { admin, owner, anna, ben, id } = await reported();
    const curry = await createPublicRecipe(app, owner, "Green curry");
    const collection = await createCollection(owner, "Weeknights");
    const bens = await createPublicRecipe(app, ben, "Pho");
    await report(anna, curry.id);
    await reportCollection(anna, collection.id);
    await call(app, ben, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "spam" } });
    await report(anna, bens.id);
    expect((await call(app, admin, `/admin/reports/${id}/suspend-owner`, { body: { note: "spam" } })).status).toBe(200);
    expect((await openList(admin)).items.map((item) => item.targetId)).toEqual([bens.id]);
    const closed = test.ctx.db.select().from(reports).where(eq(reports.targetOwnerId, owner.id)).all();
    expect(closed).toHaveLength(5);
    expect(closed.every((row) => row.resolution === "owner_suspended" && row.resolvedBy === admin.id && row.resolutionNote === "spam")).toBe(true);
  });

  it("suspend-owner bans the reported user", async () => {
    const { admin, owner, anna } = await setup();
    await call(app, anna, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "offensive" } });
    const id = (await openList(admin)).items[0]!.id;
    expect((await call(app, admin, `/admin/reports/${id}/suspend-owner`, { method: "POST" })).status).toBe(200);
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).get()?.banned).toBe(true);
  });

  it("answers 409 to an action on a closed report", async () => {
    const { admin, id } = await reported();
    await call(app, admin, `/admin/reports/${id}/dismiss`, { method: "POST" });
    for (const action of ["dismiss", "resolve", "make-private", "suspend-owner"]) {
      expect((await call(app, admin, `/admin/reports/${id}/${action}`, { method: "POST" })).status).toBe(409);
    }
  });

  it("rejects actions from regular users", async () => {
    const { anna, id } = await reported();
    expect((await call(app, anna, `/admin/reports/${id}/dismiss`, { method: "POST" })).status).toBe(403);
  });
});

describe("reports that close by themselves", () => {
  it("stays open while the owner keeps the recipe private, and closes when they delete it, keeping the title", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    const curry = await createPublicRecipe(app, owner, "Green curry");
    await report(anna, plum.id);
    await report(ben, curry.id);
    const body: Record<string, unknown> = await jsonOf(await call(app, owner, `/recipes/${plum.id}`));
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...body, visibility: "private" } })).status).toBe(200);
    expect((await call(app, owner, `/recipes/${curry.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await openList(admin)).items).toMatchObject([{ targetId: plum.id, title: "Plum cake", available: false, status: "open" }]);
    const closed = await openList(admin, "?status=resolved");
    expect(closed.items).toMatchObject([{ targetId: curry.id, title: "Green curry", available: false }]);
    const detail: AdminReportDetail = await jsonOf(await call(app, admin, `/admin/reports/${closed.items[0]!.id}`));
    expect(detail).toMatchObject({ resolution: "target_gone", resolvedBy: null });
    // Making it private is no news for the reporter
    expect(test.ctx.db.select({ userId: notifications.userId }).from(notifications).where(eq(notifications.kind, "report_resolved")).all()).toEqual([{ userId: ben.id }]);
    // Nothing to act on while it is private, but the admin can still close the reports
    const openId = (await openList(admin)).items[0]!.id;
    expect((await call(app, admin, `/admin/reports/${openId}/make-private`, { method: "POST" })).status).toBe(409);
    expect((await call(app, admin, `/admin/reports/${openId}/dismiss`, { method: "POST" })).status).toBe(200);
  });

  it("still suspends the owner of a recipe or collection they made private after the report", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    const body: Record<string, unknown> = await jsonOf(await call(app, owner, `/recipes/${plum.id}`));
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...body, visibility: "private" } })).status).toBe(200);
    const group = (await openList(admin)).items[0]!;
    expect(group).toMatchObject({ targetId: plum.id, available: false, status: "open" });
    const response = await call(app, admin, `/admin/reports/${group.id}/suspend-owner`, { method: "POST" });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toMatchObject({ status: "resolved", resolution: "owner_suspended" });
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, owner.id)).get()?.banned).toBe(true);

    const second = await createTestUser(test.ctx);
    const collection = await createCollection(second, "Brunch");
    await reportCollection(ben, collection.id);
    expect((await call(app, second, `/collections/${collection.id}`, { method: "PATCH", body: { visibility: "private" } })).status).toBe(200);
    const hidden = (await openList(admin)).items[0]!;
    expect(hidden).toMatchObject({ targetId: collection.id, available: false });
    expect((await call(app, admin, `/admin/reports/${hidden.id}/suspend-owner`, { method: "POST" })).status).toBe(200);
    expect(test.ctx.db.select().from(userTable).where(eq(userTable.id, second.id)).get()?.banned).toBe(true);
  });

  it("shows the live title only while the target is public", async () => {
    const { admin, owner, anna } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    const body: Record<string, unknown> = await jsonOf(await call(app, owner, `/recipes/${plum.id}`));
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...body, title: "Plum tart" } })).status).toBe(200);
    expect((await openList(admin)).items[0]).toMatchObject({ title: "Plum tart", available: true });
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...body, title: "My private notes", visibility: "private" } })).status).toBe(200);
    const hidden = (await openList(admin)).items[0]!;
    expect(hidden).toMatchObject({ title: "Plum cake", available: false });
    expect(((await jsonOf(await call(app, admin, `/admin/reports/${hidden.id}`))) as AdminReportDetail).title).toBe("Plum cake");
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...body, title: "Plum tart", visibility: "public" } })).status).toBe(200);
    expect((await openList(admin)).items[0]).toMatchObject({ title: "Plum tart", available: true, status: "open" });
  });

  it("counts open reported targets in the overview", async () => {
    const { admin, owner, anna, ben } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    await report(ben, plum.id);
    await call(app, anna, "/reports", { body: { targetType: "user", targetId: ben.id, reason: "spam" } });
    expect((await jsonOf(await call(app, admin, "/admin/overview"))).openReports).toBe(2);
  });
});

describe("make-private on a recipe", () => {
  it("makes a save from an editor opened before refused, so it cannot make the recipe public again", async () => {
    const { admin, owner, anna } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    const open = await jsonOf(await call(app, owner, `/recipes/${plum.id}`));
    const group = (await openList(admin)).items[0]!;
    expect((await call(app, admin, `/admin/reports/${group.id}/make-private`, { method: "POST" })).status).toBe(200);
    const save = await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...open, baseUpdatedAt: open.updatedAt } });
    expect(save.status).toBe(409);
    expect((await jsonOf(save)).error).toBe("recipe_changed");
    expect((await jsonOf(await call(app, owner, `/recipes/${plum.id}`))).visibility).toBe("private");
  });
});

describe("account deletion", () => {
  it("closes open reports on recipes that went with the account after they were made private", async () => {
    const { admin, owner, anna } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    const open = await jsonOf(await call(app, owner, `/recipes/${plum.id}`));
    expect((await call(app, owner, `/recipes/${plum.id}`, { method: "PUT", body: { ...open, visibility: "private" } })).status).toBe(200);
    expect((await openList(admin)).total).toBe(1);
    await deleteAccount(test.ctx, owner.id);
    expect((await openList(admin)).total).toBe(0);
    expect((await openList(admin, "?status=resolved")).items[0]).toMatchObject({ title: "Plum cake", available: false });
  });

  it("keeps the reports of a deleted reporter, without their id", async () => {
    const { admin, owner, anna } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    await deleteAccount(test.ctx, anna.id);
    const id = (await openList(admin)).items[0]!.id;
    const detail: AdminReportDetail = await jsonOf(await call(app, admin, `/admin/reports/${id}`));
    expect(detail.status).toBe("open");
    expect(detail.reports[0]!.reporter).toBeNull();
  });

  it("closes reports about a deleted profile and keeps only a neutral snapshot", async () => {
    const { admin, owner, anna } = await setup();
    await call(app, anna, "/reports", { body: { targetType: "user", targetId: owner.id, reason: "spam" } });
    await deleteAccount(test.ctx, owner.id);
    expect((await openList(admin)).total).toBe(0);
    const closed = await openList(admin, "?status=resolved");
    expect(closed.items[0]).toMatchObject({ title: "Deleted user", available: false, owner: { id: "deleted-user", displayName: "Deleted user" } });
  });

  it("leaves open reports on public recipes of a deleted owner, now by the placeholder, and refuses to suspend it", async () => {
    const { admin, owner, anna } = await setup();
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    await deleteAccount(test.ctx, owner.id);
    const group = (await openList(admin)).items[0]!;
    expect(group).toMatchObject({ title: "Plum cake", available: true, owner: { id: "deleted-user", displayName: "Deleted user" } });
    expect((await call(app, admin, `/admin/reports/${group.id}/suspend-owner`, { method: "POST" })).status).toBe(409);
    expect((await call(app, admin, `/admin/reports/${group.id}/make-private`, { method: "POST" })).status).toBe(200);
  });

  it("keeps the title and the closing admin after the recipe and the admin are gone", async () => {
    const { owner, anna } = await setup();
    const second = await createTestUser(test.ctx, { role: "admin" });
    const plum = await createPublicRecipe(app, owner, "Plum cake");
    await report(anna, plum.id);
    const id = test.ctx.db.select().from(reports).get()!.id;
    await call(app, second, `/admin/reports/${id}/dismiss`, { method: "POST" });
    await call(app, owner, `/recipes/${plum.id}`, { method: "DELETE" });
    await deleteAccount(test.ctx, second.id);
    const row = test.ctx.db.select().from(reports).get()!;
    expect(row).toMatchObject({ targetTitle: "Plum cake", resolvedBy: null, status: "dismissed" });
  });
});

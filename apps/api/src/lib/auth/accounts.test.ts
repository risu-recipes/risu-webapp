import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createApp } from "../../app";
import { householdMembers, households, invites, recipes } from "../../db/schema";
import { createTestUser, jsonOf, request } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { createInvite } from "../invites/invites";
import { deleteAccount } from "./accounts";
import { deletedUserId, ensureDeletedUser } from "./deletedUser";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const count = (table: string) => (test.ctx.db.$client.query(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

/** Every row that still holds `userId` in a text column, as `table.column` */
function rowsNaming(userId: string): string[] {
  const db = test.ctx.db.$client;
  const tables = db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'recipe_search%'").all() as Array<{ name: string }>;
  return tables.flatMap(({ name }) => {
    const columns = db.query("SELECT name FROM pragma_table_info(?) WHERE upper(type) = 'TEXT'").all(name) as Array<{ name: string }>;
    return columns.flatMap((column) => {
      const { n } = db.query(`SELECT count(*) AS n FROM "${name}" WHERE "${column.name}" = ?`).get(userId) as { n: number };
      return n > 0 ? [`${name}.${column.name}`] : [];
    });
  });
}

/** A user with something in every part of the app, made through the API */
async function busyUser(): Promise<{ user: TestUser; friend: TestUser }> {
  await createTestUser(test.ctx);
  const user = await createTestUser(test.ctx);
  const friend = await createTestUser(test.ctx);
  const app = createApp(test.ctx);
  const as = (who: TestUser) => async (path: string, method: string, body?: unknown) => {
    const response = await request(app, `/api/v1${path}`, { method, body: body ?? {}, cookie: who.cookie });
    expect(response.status, `${method} ${path}`).toBeLessThan(300);
    return response.status === 204 ? undefined : jsonOf(response);
  };
  const mine = as(user);
  const theirs = as(friend);
  const recipe = (who: typeof mine, visibility: string) => who("/recipes", "POST", { title: `Soup ${visibility}`, language: "en", visibility });
  const own = await Promise.all(["private", "household", "public"].map((visibility) => recipe(mine, visibility)));
  const friendsPublic = await recipe(theirs, "public");
  await theirs(`/recipes/${own[2].id}/save`, "PUT");
  await mine(`/recipes/${friendsPublic.id}/save`, "PUT");
  await mine(`/recipes/${friendsPublic.id}/copy`, "POST");
  await mine(`/recipes/${own[0].id}/cooked`, "POST");
  await mine(`/recipes/${friendsPublic.id}/rating`, "PUT", { stars: 4 });
  await mine(`/recipes/${own[0].id}/share-links`, "POST");
  const collection = await mine("/collections", "POST", { name: "Mine", visibility: "public" });
  await theirs(`/collections/${collection.id}/save`, "PUT");
  await mine("/reports", "POST", { targetType: "recipe", targetId: friendsPublic.id, reason: "spam" });
  await theirs("/reports", "POST", { targetType: "user", targetId: user.id, reason: "spam" });
  await mine("/webhooks", "POST", { url: "https://hooks.example.com/in", events: ["recipe.created"] });
  await mine("/api-keys", "POST", { name: "Script", scopes: ["recipes:read"] });
  await mine("/shopping-list/items", "POST", { name: "Milk" });
  const plan = await mine("/meal-plan?from=2026-12-01&to=2026-12-07", "GET");
  await mine("/meal-plan/entries", "POST", { date: "2026-12-02", slotId: plan.plan.slots[0].id, title: "Pancakes" });
  // A household with the friend, and an invite from the user to someone else
  await mine("/household", "POST", { name: "Home" });
  const invite = await mine("/household/invites", "POST", { userId: friend.id });
  await theirs(`/household/invites/${invite.invite.id}/accept`, "POST", { confirm: true });
  await mine("/household/invites", "POST", {});
  await mine("/shopping-list/items", "POST", { name: "Household milk" });
  return { user, friend };
}

describe("deleteAccount", () => {
  it("leaves no row that names the user, apart from the closed reports about their profile", async () => {
    const { user } = await busyUser();
    expect(rowsNaming(user.id).length).toBeGreaterThan(10);
    await deleteAccount(test.ctx, user.id);
    expect(rowsNaming(user.id)).toEqual(["reports.target_id"]);
  });

  it("can be run again after a step failed partway, and the account still works in between", async () => {
    const { user } = await busyUser();
    const removeImages = spyOn(test.ctx.images, "removeRecipeImages").mockRejectedValueOnce(new Error("disk gone"));
    await expect(deleteAccount(test.ctx, user.id)).rejects.toThrow("disk gone");
    removeImages.mockRestore();
    const app = createApp(test.ctx);
    expect((await request(app, "/api/v1/me", { cookie: user.cookie })).status).toBe(200);
    await deleteAccount(test.ctx, user.id);
    expect(rowsNaming(user.id)).toEqual(["reports.target_id"]);
    expect(count(`user WHERE id = '${user.id}'`)).toBe(0);
  });

  it("removes the user and what hangs off the account", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    await deleteAccount(test.ctx, user.id);
    expect(count("user")).toBe(1);
    expect(count(`account WHERE user_id = '${user.id}'`)).toBe(0);
    expect(count(`session WHERE user_id = '${user.id}'`)).toBe(0);
  });

  it("hands a household to the longest-standing member", async () => {
    await createTestUser(test.ctx);
    const manager = await createTestUser(test.ctx);
    const early = await createTestUser(test.ctx);
    const late = await createTestUser(test.ctx);
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: manager.id, timezone: "UTC" }).run();
    test.ctx.db.insert(householdMembers).values([
      { householdId: "h", userId: manager.id, joinedAt: new Date(1000) },
      { householdId: "h", userId: late.id, joinedAt: new Date(3000) },
      { householdId: "h", userId: early.id, joinedAt: new Date(2000) },
    ]).run();

    await deleteAccount(test.ctx, manager.id);
    const household = test.ctx.db.$client.query("SELECT manager_user_id FROM households WHERE id = 'h'").get();
    expect(household).toEqual({ manager_user_id: early.id });
    expect(count("household_members")).toBe(2);
  });

  it("removes a household that has no one left", async () => {
    await createTestUser(test.ctx);
    const manager = await createTestUser(test.ctx);
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: manager.id, timezone: "UTC" }).run();
    test.ctx.db.insert(householdMembers).values({ householdId: "h", userId: manager.id }).run();
    await deleteAccount(test.ctx, manager.id);
    expect(count("households")).toBe(0);
  });

  it("removes the avatar file and its row", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    await test.ctx.images.save({ kind: "avatar", userId: user.id }, new Uint8Array([1, 2, 3]), "image/webp");
    expect(await test.ctx.storage.exists(`avatars/${user.id}.webp`)).toBe(true);

    await deleteAccount(test.ctx, user.id);
    expect(await test.ctx.storage.exists(`avatars/${user.id}.webp`)).toBe(false);
    expect(count(`images WHERE owner_id = '${user.id}'`)).toBe(0);
  });

  it("removes two-factor setups and the invites the user created", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    test.ctx.db.$client.run("INSERT INTO two_factor (id, secret, backup_codes, user_id) VALUES ('t', 's', 'b', ?)", [user.id]);
    createInvite(test.ctx, { createdBy: user.id });

    await deleteAccount(test.ctx, user.id);
    expect(count("two_factor")).toBe(0);
    expect(test.ctx.db.select().from(invites).all()).toHaveLength(0);
  });

  it("refuses to delete the last active admin, also when the others are banned", async () => {
    const admin = await createTestUser(test.ctx);
    await expect(deleteAccount(test.ctx, admin.id)).rejects.toMatchObject({ status: 409, code: "last_admin" });
    await createTestUser(test.ctx, { role: "admin", banned: true });
    await expect(deleteAccount(test.ctx, admin.id)).rejects.toMatchObject({ code: "last_admin" });
    expect(count("user")).toBe(2);
  });

  it("deletes an admin when another active one is left", async () => {
    const first = await createTestUser(test.ctx);
    await createTestUser(test.ctx, { role: "admin" });
    await deleteAccount(test.ctx, first.id);
    expect(count("user")).toBe(1);
  });

  it("lets only one of two admins go when both are deleted at the same time", async () => {
    const first = await createTestUser(test.ctx);
    const second = await createTestUser(test.ctx, { role: "admin" });
    const results = await Promise.allSettled([deleteAccount(test.ctx, first.id), deleteAccount(test.ctx, second.id)]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "last_admin" } });
    expect(count("user WHERE role = 'admin'")).toBe(1);
  });

  it("keeps deleting after a refused deletion", async () => {
    const admin = await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    await expect(deleteAccount(test.ctx, admin.id)).rejects.toMatchObject({ code: "last_admin" });
    await deleteAccount(test.ctx, user.id);
    expect(count("user")).toBe(1);
  });

  it("never deletes the placeholder for deleted users", async () => {
    await createTestUser(test.ctx);
    ensureDeletedUser(test.ctx.db);
    await expect(deleteAccount(test.ctx, deletedUserId)).rejects.toThrow("placeholder");
    expect(count(`user WHERE id = '${deletedUserId}'`)).toBe(1);
  });

  describe("recipes", () => {
    function addRecipe(ownerId: string, id: string, visibility: "private" | "household" | "public") {
      test.ctx.db
        .insert(recipes)
        .values({
          id,
          ownerId,
          title: id,
          description: "",
          language: "en",
          visibility,
          difficulty: 0,
          prepTime: 0,
          cookingTime: 0,
          amountsTo: { amount: 0, unit: "" },
          ingredientCategories: [],
          stepCategories: [],
          note: "",
          sources: [],
        })
        .run();
    }

    it("deletes private and household recipes with their images and keeps public ones for the deleted user", async () => {
      await createTestUser(test.ctx);
      const user = await createTestUser(test.ctx);
      const other = await createTestUser(test.ctx);
      addRecipe(user.id, "private", "private");
      addRecipe(user.id, "shared", "household");
      addRecipe(user.id, "public", "public");
      addRecipe(other.id, "others", "private");
      await test.ctx.images.save({ kind: "cover", recipeId: "private" }, new Uint8Array([1]), "image/webp");
      await test.ctx.images.save({ kind: "cover", recipeId: "public" }, new Uint8Array([1]), "image/webp");

      await deleteAccount(test.ctx, user.id);
      const rows = test.ctx.db.select().from(recipes).all();
      expect(rows.map((row) => [row.id, row.ownerId]).sort()).toEqual([["others", other.id], ["public", deletedUserId]]);
      expect(await test.ctx.storage.exists("recipes/private/cover.webp")).toBe(false);
      expect(await test.ctx.storage.exists("recipes/public/cover.webp")).toBe(true);
    });

    it("hands household recipes and their images to the household's manager when there is another member", async () => {
      await createTestUser(test.ctx);
      const manager = await createTestUser(test.ctx);
      const user = await createTestUser(test.ctx);
      const now = new Date();
      const household = test.ctx.db.insert(households).values({ name: "Home", timezone: "UTC", managerUserId: manager.id, createdAt: now }).returning().get();
      test.ctx.db.insert(householdMembers).values([{ householdId: household.id, userId: manager.id, joinedAt: now }, { householdId: household.id, userId: user.id, joinedAt: now }]).run();
      addRecipe(user.id, "shared", "household");
      await test.ctx.images.save({ kind: "cover", recipeId: "shared" }, new Uint8Array([1]), "image/webp");
      await deleteAccount(test.ctx, user.id);
      expect(test.ctx.db.select().from(recipes).all().map((row) => [row.id, row.ownerId, row.visibility])).toEqual([["shared", manager.id, "household"]]);
      expect(await test.ctx.storage.exists("recipes/shared/cover.webp")).toBe(true);
    });

    it("does not create the placeholder when there is nothing public to keep", async () => {
      await createTestUser(test.ctx);
      const user = await createTestUser(test.ctx);
      addRecipe(user.id, "private", "private");
      await deleteAccount(test.ctx, user.id);
      expect(count(`user WHERE id = '${deletedUserId}'`)).toBe(0);
    });

    it("keeps the public recipes readable, by the deleted user", async () => {
      await createTestUser(test.ctx);
      const user = await createTestUser(test.ctx);
      const reader = await createTestUser(test.ctx);
      addRecipe(user.id, "public", "public");
      await deleteAccount(test.ctx, user.id);
      const response = await createApp(test.ctx).request("/api/v1/recipes/public", { headers: { cookie: reader.cookie } });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ owner: { id: deletedUserId, displayName: "Deleted user" } });
    });
  });
});

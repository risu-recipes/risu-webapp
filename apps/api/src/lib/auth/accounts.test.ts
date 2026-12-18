import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../../app";
import { householdMembers, households, invites, recipes } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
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

describe("deleteAccount", () => {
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

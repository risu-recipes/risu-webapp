import type { UserProfile } from "@risu/shared/user";
import type { TestUser } from "../test/authHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { user as userTable } from "../db/schema";
import { ensureDeletedUser } from "../lib/auth/account/deletedUser";
import { updateSettings } from "../lib/instance/settings";
import { createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const profile = (viewer: TestUser | undefined, userId: string, query = "") => request(app, `/api/v1/users/${userId}/profile${query}`, { cookie: viewer?.cookie });

async function setup() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  const bob = await createTestUser(test.ctx);
  return { admin, alice, bob };
}

describe("GET /api/v1/users/:id/profile", () => {
  it("shows the public part of a profile to signed-in users", async () => {
    const { alice, bob } = await setup();
    test.ctx.db.update(userTable).set({ displayName: "Alice A.", bio: "Bakes bread", image: `/api/v1/images/avatars/${alice.id}?v=3` }).where(eq(userTable.id, alice.id)).run();
    await createRecipe(app, alice, { title: "Public one", visibility: "public" });
    const response = await profile(bob, alice.id);
    expect(response.status).toBe(200);
    const body = (await jsonOf(response)) as UserProfile;
    expect(body).toMatchObject({
      id: alice.id,
      displayName: "Alice A.",
      bio: "Bakes bread",
      avatarUrl: `/api/v1/images/avatars/${alice.id}?v=3`,
      publicRecipeCount: 1,
    });
    expect(new Date(body.memberSince).toString()).not.toBe("Invalid Date");
    expect(body.recipes.items.map((recipe) => recipe.title)).toEqual(["Public one"]);
    expect(body).not.toHaveProperty("email");
  });

  it("falls back to the account name, and never passes on a provider picture", async () => {
    const { alice, bob } = await setup();
    test.ctx.db.update(userTable).set({ image: "https://idp.example.com/alice.png" }).where(eq(userTable.id, alice.id)).run();
    const body = (await jsonOf(await profile(bob, alice.id))) as UserProfile;
    expect(body.displayName).toBe(alice.email.split("@")[0]);
    expect(body.avatarUrl).toBeNull();
    expect(body.bio).toBeNull();
    expect(body.recipes).toMatchObject({ items: [], total: 0 });
  });

  it("lists public recipes only, never private or household ones, and only the person's own", async () => {
    const { alice, bob } = await setup();
    await createRecipe(app, alice, { title: "Public", visibility: "public" });
    await createRecipe(app, alice, { title: "Private", visibility: "private" });
    await createRecipe(app, alice, { title: "Household", visibility: "household" });
    await createRecipe(app, bob, { title: "Bobs public", visibility: "public" });
    for (const viewer of [alice, bob]) {
      const body = (await jsonOf(await profile(viewer, alice.id))) as UserProfile;
      expect(body.recipes.items.map((recipe) => recipe.title)).toEqual(["Public"]);
      expect(body.publicRecipeCount).toBe(1);
    }
  });

  it("pages the recipes while the count stays the total", async () => {
    const { alice, bob } = await setup();
    for (const title of ["A", "B", "C"]) {
      await createRecipe(app, alice, { title, visibility: "public" });
    }
    const body = (await jsonOf(await profile(bob, alice.id, "?pageSize=2&page=2&sort=newest"))) as UserProfile;
    expect(body.recipes).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(body.recipes.items).toHaveLength(1);
    expect(body.publicRecipeCount).toBe(3);
    expect((await profile(bob, alice.id, "?pageSize=0")).status).toBe(400);
  });

  it("is open to visitors only while public content is on", async () => {
    const { alice } = await setup();
    await createRecipe(app, alice, { title: "Public", visibility: "public" });
    expect((await profile(undefined, alice.id)).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    const response = await profile(undefined, alice.id);
    expect(response.status).toBe(200);
    expect(((await jsonOf(response)) as UserProfile).recipes.items).toHaveLength(1);
  });

  it("tells visitors nothing about which users exist while public content is off", async () => {
    const { alice } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const byUsername = (username: string) => request(app, `/api/v1/users/by-username/${username}/profile`);
    const responses = [await byUsername(alice.username), await byUsername("nobody123"), await byUsername(banned.username), await profile(undefined, "nobody")];
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401]);
    expect(await jsonOf(responses[1])).toEqual(await jsonOf(responses[0]));
  });

  it("is 404 for unknown ids, the deleted-user placeholder and banned users", async () => {
    const { alice, bob } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    const expiredBan = await createTestUser(test.ctx, { banned: true, banExpires: new Date(Date.now() - 1000) });
    ensureDeletedUser(test.ctx.db);
    expect((await profile(bob, "nobody")).status).toBe(404);
    expect((await profile(bob, "deleted-user")).status).toBe(404);
    expect((await profile(bob, banned.id)).status).toBe(404);
    // Also for visitors, when they may look at all
    updateSettings(test.ctx, { publicContent: true });
    expect((await profile(undefined, banned.id)).status).toBe(404);
    expect((await profile(undefined, "deleted-user")).status).toBe(404);
    expect((await profile(bob, expiredBan.id)).status).toBe(200);
    expect((await profile(bob, alice.id)).status).toBe(200);
  });

  it("is refused for banned viewers", async () => {
    const { alice } = await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await profile(banned, alice.id)).status).toBe(403);
  });
});

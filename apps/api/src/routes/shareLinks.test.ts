import type { Recipe } from "@risu/shared/recipe";
import type { CreatedShareLink, MyShareLink, SharedRecipe, ShareLink } from "@risu/shared/share";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { recipes, shareLinks, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { rateLimits } from "../lib/auth/rateLimits";
import { updateSettings } from "../lib/instance/settings";
import { hashToken } from "../lib/invites/invites";
import { createTestUser, jsonOf, request, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { photoWithGps } from "../test/images";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

function start(env: Record<string, string> = {}) {
  test = createTestContext(env);
  app = createApp(test.ctx);
}

beforeEach(() => start());

afterEach(() => {
  test.cleanup();
});

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const call = (user: TestUser | undefined, path: string, method = "GET", body?: unknown) => request(app, `/api/v1${path}`, { method, body, cookie: user?.cookie });

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const other = await createTestUser(test.ctx);
  return { admin, owner, other };
}

async function createRecipe(user: TestUser, title = "Soup", visibility = "private"): Promise<Recipe> {
  const response = await call(user, "/recipes", "POST", {
    title,
    language: "en",
    visibility,
    rating: 4,
    amountsTo: { amount: 2, unit: "servings" },
    ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Water", amount: 1, unit: "l" }] }],
    stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil" }, { id: "s2", text: "Stir" }] }],
  });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

async function upload(user: TestUser, path: string) {
  const response = await app.request(`/api/v1${path}`, { method: "PUT", headers: { "origin": testOrigin, "content-type": "image/jpeg", "cookie": user.cookie }, body: await photoWithGps() });
  expect(response.status).toBe(200);
}

async function share(user: TestUser, recipe: Recipe, body: unknown = {}): Promise<CreatedShareLink> {
  const response = await call(user, `/recipes/${recipe.id}/share-links`, "POST", body);
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const open = (token: string, path = "") => call(undefined, `/shared/${token}${path}`);

describe("creating, listing and revoking", () => {
  it("lets the owner create a link and list it with its url, to copy it again", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    expect(created.url).toBe(`https://recipes.example.com/s/${created.token}`);
    expect(created.token.length).toBeGreaterThanOrEqual(40);
    expect(created.link).toMatchObject({ recipeId: recipe.id, url: created.url, expiresAt: null, expired: false });
    const list = (await jsonOf(await call(owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list).toEqual([created.link]);
    expect(list[0]!.url).toBe(created.url);
  });

  it("sets an expiry in days and rejects bad values", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe, { expiresInDays: 7 });
    const days = (new Date(created.link.expiresAt!).getTime() - new Date(created.link.createdAt).getTime()) / 86_400_000;
    expect(days).toBeCloseTo(7, 3);
    for (const body of [{ expiresInDays: 0 }, { expiresInDays: 1.5 }, { expiresInDays: 400 }, { other: 1 }]) {
      expect((await call(owner, `/recipes/${recipe.id}/share-links`, "POST", body)).status).toBe(400);
    }
  });

  it("works for public and household recipes too", async () => {
    const { owner } = await setup();
    for (const visibility of ["public", "household"]) {
      const recipe = await createRecipe(owner, visibility, visibility);
      expect(await share(owner, recipe)).toMatchObject({ link: { recipeId: recipe.id } });
    }
  });

  it("is only for the owner: 404 for recipes they cannot read, 403 for ones they can", async () => {
    const { owner, other } = await setup();
    const priv = await createRecipe(owner, "Private");
    const pub = await createRecipe(owner, "Public", "public");
    const created = await share(owner, pub);
    expect((await call(other, `/recipes/${priv.id}/share-links`, "POST", {})).status).toBe(404);
    expect((await call(other, `/recipes/${priv.id}/share-links`)).status).toBe(404);
    expect((await call(other, `/recipes/${pub.id}/share-links`, "POST", {})).status).toBe(403);
    expect((await call(other, `/recipes/${pub.id}/share-links`)).status).toBe(403);
    expect((await call(other, `/recipes/${pub.id}/share-links/${created.link.id}`, "DELETE")).status).toBe(403);
    expect((await call(other, `/recipes/${priv.id}/share-links/${created.link.id}`, "DELETE")).status).toBe(404);
    expect((await call(owner, "/recipes/nope/share-links", "POST", {})).status).toBe(404);
    expect((await open(created.token)).status).toBe(200);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(undefined, `/recipes/${recipe.id}/share-links`, "POST", {})).status).toBe(401);
    expect((await call(undefined, `/recipes/${recipe.id}/share-links`)).status).toBe(401);
    expect((await call(undefined, "/me/share-links")).status).toBe(401);
    expect((await call(banned, "/me/share-links")).status).toBe(403);
  });

  it("revokes a link, also twice, and the others keep working", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const first = await share(owner, recipe);
    const second = await share(owner, recipe);
    expect((await call(owner, `/recipes/${recipe.id}/share-links/${first.link.id}`, "DELETE")).status).toBe(204);
    expect((await call(owner, `/recipes/${recipe.id}/share-links/${first.link.id}`, "DELETE")).status).toBe(204);
    expect((await open(first.token)).status).toBe(404);
    expect((await open(second.token)).status).toBe(200);
    const list = (await jsonOf(await call(owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list.map((link) => link.id)).toEqual([second.link.id]);
    expect((await call(owner, `/recipes/${recipe.id}/share-links/nope`, "DELETE")).status).toBe(404);
  });

  it("does not revoke a link through another recipe", async () => {
    const { owner } = await setup();
    const a = await createRecipe(owner, "A");
    const b = await createRecipe(owner, "B");
    const created = await share(owner, a);
    expect((await call(owner, `/recipes/${b.id}/share-links/${created.link.id}`, "DELETE")).status).toBe(404);
    expect((await open(created.token)).status).toBe(200);
  });

  it("lists all of my links with the recipe title, not the ones of others or revoked ones", async () => {
    const { owner, other } = await setup();
    const a = await createRecipe(owner, "Plum cake");
    const b = await createRecipe(owner, "Banana bread");
    const mine = await share(owner, a);
    const revoked = await share(owner, b);
    await share(other, await createRecipe(other, "Theirs"));
    await call(owner, `/recipes/${b.id}/share-links/${revoked.link.id}`, "DELETE");
    const items = (await jsonOf(await call(owner, "/me/share-links"))).items as MyShareLink[];
    expect(items).toEqual([{ ...mine.link, recipe: { id: a.id, title: "Plum cake" } }]);
    expect(items[0]!.url).toBe(mine.url);
  });

  it("allows a limited number of working links per recipe; revoked and expired ones do not count", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const other = await createRecipe(owner, "Other");
    const links: CreatedShareLink[] = [];
    for (let index = 0; index < maxShareLinksPerRecipe; index++) {
      links.push(await share(owner, recipe));
    }
    const refused = await call(owner, `/recipes/${recipe.id}/share-links`, "POST", {});
    expect(refused.status).toBe(409);
    expect((await jsonOf(refused)).error).toBe("share_link_limit");
    // Other recipes have their own allowance
    await share(owner, other);
    await call(owner, `/recipes/${recipe.id}/share-links/${links[0]!.link.id}`, "DELETE");
    await share(owner, recipe);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, links[1]!.link.id)).run();
    await share(owner, recipe);
    expect((await call(owner, `/recipes/${recipe.id}/share-links`, "POST", {})).status).toBe(409);
  });

  it("keeps expired links in the list, marked as expired", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe, { expiresInDays: 1 });
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, created.link.id)).run();
    const items = (await jsonOf(await call(owner, "/me/share-links"))).items as MyShareLink[];
    expect(items[0]).toMatchObject({ id: created.link.id, expired: true });
  });
});

describe("the token", () => {
  it("is looked up by its hash, kept for the owner, and cleared when the link is revoked", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    const row = () => test.ctx.db.select().from(shareLinks).where(eq(shareLinks.id, created.link.id)).get()!;
    expect(row().tokenHash).toBe(hashToken(created.token));
    expect(row().token).toBe(created.token);
    await call(owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, "DELETE");
    expect(row().token).toBeNull();
    expect((await open(created.token)).status).toBe(404);
  });

  it("goes only to the person who made the link", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    // A link whose maker is not the viewer (the recipe's owner always makes them; this guards the rule itself)
    const maker = await createTestUser(test.ctx);
    test.ctx.db.update(shareLinks).set({ createdBy: maker.id }).where(eq(shareLinks.id, created.link.id)).run();
    const list = (await jsonOf(await call(owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list).toEqual([{ ...created.link, url: null }]);
    expect(JSON.stringify(list)).not.toContain(created.token);
  });

  it("is null for a link made before links were kept", async () => {
    const { owner } = await setup();
    const created = await share(owner, await createRecipe(owner));
    test.ctx.db.update(shareLinks).set({ token: null }).where(eq(shareLinks.id, created.link.id)).run();
    const items = (await jsonOf(await call(owner, "/me/share-links"))).items as MyShareLink[];
    expect(items[0]).toMatchObject({ id: created.link.id, url: null });
    expect((await open(created.token)).status).toBe(200);
  });
});

describe("GET /api/v1/shared/:token", () => {
  it("shows the recipe to a visitor while public content is off, without personal data", async () => {
    const { owner } = await setup();
    updateSettings(test.ctx, { publicContent: false });
    const recipe = await createRecipe(owner, "Soup", "private");
    const created = await share(owner, recipe);
    expect((await call(undefined, `/recipes/${recipe.id}`)).status).toBe(404);
    const response = await open(created.token);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex");
    const shared = (await jsonOf(response)) as SharedRecipe;
    expect(shared).toMatchObject({ title: "Soup", language: "en", totalTime: 0, coverUrl: null, stepPictureUrls: {}, owner: { displayName: expect.any(String) } });
    expect(shared.ingredientCategories[0].ingredients[0].name).toBe("Water");
    expect(Object.keys(shared.owner)).toEqual(["displayName"]);
    for (const key of ["id", "rating", "labelIds", "visibility", "saved", "basedOn", "lastCookedAt", "categoryIds", "ownerId"]) {
      expect(shared).not.toHaveProperty(key);
    }
    expect(JSON.stringify(shared)).not.toContain(owner.id);
  });

  it("works for a signed-in user without access too, and follows changes of the recipe", async () => {
    const { owner, other } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    expect((await call(other, `/shared/${created.token}`)).status).toBe(200);
    const { id: _id, owner: _o, totalTime: _t, createdAt: _c, updatedAt: _u, hasCover: _h, stepPictureIds: _s, imageVersion: _i, labelIds: _l, lastCookedAt: _lc, saved: _sv, basedOn: _b, ...input } = recipe;
    await call(owner, `/recipes/${recipe.id}`, "PUT", { ...input, title: "Better soup" });
    expect((await jsonOf(await open(created.token))).title).toBe("Better soup");
  });

  it("is 404 for unknown tokens, the same as for revoked ones", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    await call(owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, "DELETE");
    const unknown = await open("nope");
    const revoked = await open(created.token);
    expect(unknown.status).toBe(404);
    expect(revoked.status).toBe(404);
    expect(await jsonOf(revoked)).toEqual(await jsonOf(unknown));
  });

  it("stops working when the link expires", async () => {
    const { owner } = await setup();
    const created = await share(owner, await createRecipe(owner), { expiresInDays: 1 });
    expect((await open(created.token)).status).toBe(200);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, created.link.id)).run();
    expect((await open(created.token)).status).toBe(404);
  });

  it("stops working when the recipe is deleted, and the link row goes", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    const created = await share(owner, recipe);
    expect((await call(owner, `/recipes/${recipe.id}`, "DELETE")).status).toBe(204);
    expect((await open(created.token)).status).toBe(404);
    expect(test.ctx.db.select().from(shareLinks).all()).toEqual([]);
  });

  it("stops working while the owner is banned and comes back when the ban ends", async () => {
    const { owner } = await setup();
    const created = await share(owner, await createRecipe(owner));
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, owner.id)).run();
    expect((await open(created.token)).status).toBe(404);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, owner.id)).run();
    expect((await open(created.token)).status).toBe(200);
  });

  it("goes away with the owner's account, also for a public recipe that stays", async () => {
    const { owner } = await setup();
    const priv = await share(owner, await createRecipe(owner, "Private"));
    const pubRecipe = await createRecipe(owner, "Public", "public");
    const pub = await share(owner, pubRecipe);
    await deleteAccount(test.ctx, owner.id);
    expect((await open(priv.token)).status).toBe(404);
    expect((await open(pub.token)).status).toBe(404);
    expect(test.ctx.db.select().from(shareLinks).all()).toEqual([]);
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.id, pubRecipe.id)).all()).toHaveLength(1);
  });
});

describe("images through the link", () => {
  it("serves cover, thumbnail and step pictures to a visitor with the right headers", async () => {
    const { owner } = await setup();
    updateSettings(test.ctx, { publicContent: false });
    const recipe = await createRecipe(owner);
    await upload(owner, `/recipes/${recipe.id}/cover`);
    await upload(owner, `/recipes/${recipe.id}/steps/s2/picture`);
    const created = await share(owner, recipe);
    const shared = (await jsonOf(await open(created.token))) as SharedRecipe;
    expect(shared.coverUrl).toStartWith(`/api/v1/shared/${created.token}/images/cover?v=`);
    expect(shared.coverThumbUrl).toStartWith(`/api/v1/shared/${created.token}/images/cover-thumb?v=`);
    expect(Object.keys(shared.stepPictureUrls)).toEqual(["s2"]);
    for (const url of [shared.coverUrl!, shared.coverThumbUrl!, shared.stepPictureUrls.s2]) {
      const response = await call(undefined, url.replace("/api/v1", ""));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/webp");
      expect(response.headers.get("cache-control")).toBe("private, max-age=86400");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("x-robots-tag")).toBe("noindex");
      const etag = response.headers.get("etag")!;
      const again = await request(app, url, { headers: { "if-none-match": etag } });
      expect(again.status).toBe(304);
      expect(again.headers.get("x-robots-tag")).toBe("noindex");
    }
    // Not the cover of a recipe's own URL without access
    expect((await call(undefined, `/images/recipes/${recipe.id}/cover`)).status).toBe(404);
  });

  it("answers 404 for steps without a picture and for odd ids", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    await upload(owner, `/recipes/${recipe.id}/steps/s2/picture`);
    const created = await share(owner, recipe);
    expect((await open(created.token, "/images/steps/s1")).status).toBe(404);
    expect((await open(created.token, "/images/steps/..%2Fx")).status).toBe(404);
    expect((await open(created.token, "/images/cover")).status).toBe(404);
  });

  it("does not serve images of another recipe through the link", async () => {
    const { owner } = await setup();
    const a = await createRecipe(owner, "A");
    const b = await createRecipe(owner, "B");
    await upload(owner, `/recipes/${b.id}/cover`);
    const created = await share(owner, a);
    expect((await open(created.token, "/images/cover")).status).toBe(404);
  });

  it("stops serving after revoke, expiry and recipe deletion", async () => {
    const { owner } = await setup();
    const recipe = await createRecipe(owner);
    await upload(owner, `/recipes/${recipe.id}/cover`);
    const created = await share(owner, recipe);
    const expiring = await share(owner, recipe, { expiresInDays: 1 });
    expect((await open(created.token, "/images/cover")).status).toBe(200);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, expiring.link.id)).run();
    expect((await open(expiring.token, "/images/cover")).status).toBe(404);
    await call(owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, "DELETE");
    expect((await open(created.token, "/images/cover")).status).toBe(404);
    const another = await share(owner, recipe);
    expect((await open(another.token, "/images/cover")).status).toBe(200);
    expect((await call(owner, `/recipes/${recipe.id}`, "DELETE")).status).toBe(204);
    expect((await open(another.token, "/images/cover")).status).toBe(404);
  });
});

describe("rate limit", () => {
  it("limits the recipe and the images per client", async () => {
    test.cleanup();
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { owner } = await setup();
    const created = await share(owner, await createRecipe(owner));
    const get = (path: string, peerIp: string) => request(app, `/api/v1/shared/${created.token}${path}`, { peerIp });
    for (let index = 0; index < rateLimits.sharedRecipe.max; index++) {
      expect((await get("", "203.0.113.7")).status).toBe(200);
    }
    const blocked = await get("", "203.0.113.7");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect(await jsonOf(blocked)).toMatchObject({ error: "rate_limited" });
    // Other clients and the image bucket are not affected
    expect((await get("", "203.0.113.8")).status).toBe(200);
    expect((await get("/images/cover", "203.0.113.7")).status).toBe(404);
  });

  // The image limit is middleware on `/:token/images/*`; it must also cover the step pictures one segment deeper
  it("counts every image path in one bucket and blocks step pictures too", async () => {
    test.cleanup();
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { owner } = await setup();
    const created = await share(owner, await createRecipe(owner));
    const get = (path: string, peerIp: string) => request(app, `/api/v1/shared/${created.token}${path}`, { peerIp });
    const paths = ["/images/cover", "/images/cover-thumb", "/images/steps/s1"];
    for (let index = 0; index < rateLimits.sharedImage.max; index++) {
      expect((await get(paths[index % paths.length]!, "203.0.113.9")).status).toBe(404);
    }
    for (const path of paths) {
      expect((await get(path, "203.0.113.9")).status).toBe(429);
    }
    // The recipe itself has its own bucket
    expect((await get("", "203.0.113.9")).status).toBe(200);
  });
});

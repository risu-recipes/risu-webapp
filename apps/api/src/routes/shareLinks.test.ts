import type { Recipe } from "@risu/shared/recipe";
import type { CreatedShareLink, MyShareLink, SharedRecipe, ShareLink } from "@risu/shared/share";
import type { TestUser } from "../test/authHelpers";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { recipes, shareLinks, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { hashToken } from "../lib/crypto/tokens";
import { rateLimits } from "../lib/http/rateLimits";
import { updateSettings } from "../lib/instance/settings";
import { call, createPublicRecipe, updateRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { photoWithGps, uploadPicture } from "../test/images";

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

async function setup() {
  // The first account of a fresh instance is the admin
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const other = await createTestUser(test.ctx);
  return { admin, owner, other };
}

/** A recipe with a rating of the owner, an ingredient and two steps, to see what a link shows of it */
const createFullRecipe = (user: TestUser, title = "Soup", visibility = "private") => createPublicRecipe(app, user, title, { visibility, rating: 4 });

async function share(user: TestUser, recipe: Recipe, body: unknown = {}): Promise<CreatedShareLink> {
  const response = await call(app, user, `/recipes/${recipe.id}/share-links`, { body });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const open = (token: string, path = "") => call(app, undefined, `/shared/${token}${path}`);

describe("creating, listing and revoking", () => {
  it("lets the owner create a link and list it with its url, to copy it again", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    expect(created.url).toBe(`https://recipes.example.com/s/${created.token}`);
    expect(created.token.length).toBeGreaterThanOrEqual(40);
    expect(created.link).toMatchObject({ recipeId: recipe.id, url: created.url, expiresAt: null, expired: false });
    const list = (await jsonOf(await call(app, owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list).toEqual([created.link]);
    expect(list[0]!.url).toBe(created.url);
  });

  it("sets an expiry in days and rejects bad values", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe, { expiresInDays: 7 });
    const days = (new Date(created.link.expiresAt!).getTime() - new Date(created.link.createdAt).getTime()) / 86_400_000;
    expect(days).toBeCloseTo(7, 3);
    for (const body of [{ expiresInDays: 0 }, { expiresInDays: 1.5 }, { expiresInDays: 400 }, { other: 1 }]) {
      expect((await call(app, owner, `/recipes/${recipe.id}/share-links`, { body })).status).toBe(400);
    }
  });

  it("works for public and household recipes too", async () => {
    const { owner } = await setup();
    for (const visibility of ["public", "household"]) {
      const recipe = await createFullRecipe(owner, visibility, visibility);
      expect(await share(owner, recipe)).toMatchObject({ link: { recipeId: recipe.id } });
    }
  });

  it("is only for the owner: 404 for recipes they cannot read, 403 for ones they can", async () => {
    const { owner, other } = await setup();
    const priv = await createFullRecipe(owner, "Private");
    const pub = await createFullRecipe(owner, "Public", "public");
    const created = await share(owner, pub);
    expect((await call(app, other, `/recipes/${priv.id}/share-links`, { body: {} })).status).toBe(404);
    expect((await call(app, other, `/recipes/${priv.id}/share-links`)).status).toBe(404);
    expect((await call(app, other, `/recipes/${pub.id}/share-links`, { body: {} })).status).toBe(403);
    expect((await call(app, other, `/recipes/${pub.id}/share-links`)).status).toBe(403);
    expect((await call(app, other, `/recipes/${pub.id}/share-links/${created.link.id}`, { method: "DELETE" })).status).toBe(403);
    expect((await call(app, other, `/recipes/${priv.id}/share-links/${created.link.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await call(app, owner, "/recipes/nope/share-links", { body: {} })).status).toBe(404);
    expect((await open(created.token)).status).toBe(200);
  });

  it("needs an account that is not banned", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, undefined, `/recipes/${recipe.id}/share-links`, { body: {} })).status).toBe(401);
    expect((await call(app, undefined, `/recipes/${recipe.id}/share-links`)).status).toBe(401);
    expect((await call(app, undefined, "/me/share-links")).status).toBe(401);
    expect((await call(app, banned, "/me/share-links")).status).toBe(403);
  });

  it("revokes a link, also twice, and the others keep working", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const first = await share(owner, recipe);
    const second = await share(owner, recipe);
    expect((await call(app, owner, `/recipes/${recipe.id}/share-links/${first.link.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(app, owner, `/recipes/${recipe.id}/share-links/${first.link.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await open(first.token)).status).toBe(404);
    expect((await open(second.token)).status).toBe(200);
    const list = (await jsonOf(await call(app, owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list.map((link) => link.id)).toEqual([second.link.id]);
    expect((await call(app, owner, `/recipes/${recipe.id}/share-links/nope`, { method: "DELETE" })).status).toBe(404);
  });

  it("does not revoke a link through another recipe", async () => {
    const { owner } = await setup();
    const a = await createFullRecipe(owner, "A");
    const b = await createFullRecipe(owner, "B");
    const created = await share(owner, a);
    expect((await call(app, owner, `/recipes/${b.id}/share-links/${created.link.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await open(created.token)).status).toBe(200);
  });

  it("lists all of my links with the recipe title, not the ones of others or revoked ones", async () => {
    const { owner, other } = await setup();
    const a = await createFullRecipe(owner, "Plum cake");
    const b = await createFullRecipe(owner, "Banana bread");
    const mine = await share(owner, a);
    const revoked = await share(owner, b);
    await share(other, await createFullRecipe(other, "Theirs"));
    await call(app, owner, `/recipes/${b.id}/share-links/${revoked.link.id}`, { method: "DELETE" });
    const items = (await jsonOf(await call(app, owner, "/me/share-links"))).items as MyShareLink[];
    expect(items).toEqual([{ ...mine.link, recipe: { id: a.id, title: "Plum cake" } }]);
    expect(items[0]!.url).toBe(mine.url);
  });

  it("allows a limited number of working links per recipe; revoked and expired ones do not count", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const other = await createFullRecipe(owner, "Other");
    const links: CreatedShareLink[] = [];
    for (let index = 0; index < maxShareLinksPerRecipe; index++) {
      links.push(await share(owner, recipe));
    }
    const refused = await call(app, owner, `/recipes/${recipe.id}/share-links`, { body: {} });
    expect(refused.status).toBe(409);
    expect((await jsonOf(refused)).error).toBe("share_link_limit");
    // Other recipes have their own allowance
    await share(owner, other);
    await call(app, owner, `/recipes/${recipe.id}/share-links/${links[0]!.link.id}`, { method: "DELETE" });
    await share(owner, recipe);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, links[1]!.link.id)).run();
    await share(owner, recipe);
    expect((await call(app, owner, `/recipes/${recipe.id}/share-links`, { body: {} })).status).toBe(409);
  });

  it("keeps expired links in the list, marked as expired", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe, { expiresInDays: 1 });
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, created.link.id)).run();
    const items = (await jsonOf(await call(app, owner, "/me/share-links"))).items as MyShareLink[];
    expect(items[0]).toMatchObject({ id: created.link.id, expired: true });
  });
});

describe("the token", () => {
  it("is looked up by its hash, kept for the owner, and cleared when the link is revoked", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    const row = () => test.ctx.db.select().from(shareLinks).where(eq(shareLinks.id, created.link.id)).get()!;
    expect(row().tokenHash).toBe(hashToken(created.token));
    expect(row().token).toBe(created.token);
    await call(app, owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, { method: "DELETE" });
    expect(row().token).toBeNull();
    expect((await open(created.token)).status).toBe(404);
  });

  it("goes only to the person who made the link", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    // A link whose maker is not the viewer (the recipe's owner always makes them; this guards the rule itself)
    const maker = await createTestUser(test.ctx);
    test.ctx.db.update(shareLinks).set({ createdBy: maker.id }).where(eq(shareLinks.id, created.link.id)).run();
    const list = (await jsonOf(await call(app, owner, `/recipes/${recipe.id}/share-links`))).items as ShareLink[];
    expect(list).toEqual([{ ...created.link, url: null }]);
    expect(JSON.stringify(list)).not.toContain(created.token);
  });
});

describe("GET /api/v1/shared/:token", () => {
  it("shows the recipe to a visitor while public content is off, without personal data", async () => {
    const { owner } = await setup();
    updateSettings(test.ctx, { publicContent: false });
    const recipe = await createFullRecipe(owner, "Soup", "private");
    const created = await share(owner, recipe);
    expect((await call(app, undefined, `/recipes/${recipe.id}`)).status).toBe(404);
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
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    expect((await call(app, other, `/shared/${created.token}`)).status).toBe(200);
    await updateRecipe(app, owner, recipe, { title: "Better soup" });
    expect((await jsonOf(await open(created.token))).title).toBe("Better soup");
  });

  it("is 404 for unknown tokens, the same as for revoked ones", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    await call(app, owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, { method: "DELETE" });
    const unknown = await open("nope");
    const revoked = await open(created.token);
    expect(unknown.status).toBe(404);
    expect(revoked.status).toBe(404);
    expect(await jsonOf(revoked)).toEqual(await jsonOf(unknown));
  });

  it("stops working when the link expires", async () => {
    const { owner } = await setup();
    const created = await share(owner, await createFullRecipe(owner), { expiresInDays: 1 });
    expect((await open(created.token)).status).toBe(200);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, created.link.id)).run();
    expect((await open(created.token)).status).toBe(404);
  });

  it("stops working when the recipe is deleted, and the link row goes", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    const created = await share(owner, recipe);
    expect((await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await open(created.token)).status).toBe(404);
    expect(test.ctx.db.select().from(shareLinks).all()).toEqual([]);
  });

  it("stops working while the owner is banned and comes back when the ban ends", async () => {
    const { owner } = await setup();
    const created = await share(owner, await createFullRecipe(owner));
    test.ctx.db.update(userTable).set({ banned: true, banExpires: null }).where(eq(userTable.id, owner.id)).run();
    expect((await open(created.token)).status).toBe(404);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, owner.id)).run();
    expect((await open(created.token)).status).toBe(200);
  });

  it("goes away with the owner's account, also for a public recipe that stays", async () => {
    const { owner } = await setup();
    const priv = await share(owner, await createFullRecipe(owner, "Private"));
    const pubRecipe = await createFullRecipe(owner, "Public", "public");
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
    const recipe = await createFullRecipe(owner);
    expect((await uploadPicture(app, owner, `/recipes/${recipe.id}/cover`, await photoWithGps())).status).toBe(200);
    expect((await call(app, owner, `/recipes/${recipe.id}/cover/position`, { method: "PUT", body: { x: 30, y: 70 } })).status).toBe(200);
    expect((await uploadPicture(app, owner, `/recipes/${recipe.id}/steps/s2/picture`, await photoWithGps())).status).toBe(200);
    const created = await share(owner, recipe);
    const shared = (await jsonOf(await open(created.token))) as SharedRecipe;
    expect(shared.coverPosition).toEqual({ x: 30, y: 70 });
    expect(shared.coverUrl).toStartWith(`/api/v1/shared/${created.token}/images/cover?v=`);
    expect(shared.coverThumbUrl).toStartWith(`/api/v1/shared/${created.token}/images/cover-thumb?v=`);
    expect(Object.keys(shared.stepPictureUrls)).toEqual(["s2"]);
    for (const url of [shared.coverUrl!, shared.coverThumbUrl!, shared.stepPictureUrls.s2]) {
      const response = await call(app, undefined, url.replace("/api/v1", ""));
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
    expect((await call(app, undefined, `/images/recipes/${recipe.id}/cover`)).status).toBe(404);
  });

  it("answers 404 for steps without a picture and for odd ids", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    expect((await uploadPicture(app, owner, `/recipes/${recipe.id}/steps/s2/picture`, await photoWithGps())).status).toBe(200);
    const created = await share(owner, recipe);
    expect((await open(created.token, "/images/steps/s1")).status).toBe(404);
    expect((await open(created.token, "/images/steps/..%2Fx")).status).toBe(404);
    expect((await open(created.token, "/images/cover")).status).toBe(404);
  });

  it("does not serve images of another recipe through the link", async () => {
    const { owner } = await setup();
    const a = await createFullRecipe(owner, "A");
    const b = await createFullRecipe(owner, "B");
    expect((await uploadPicture(app, owner, `/recipes/${b.id}/cover`, await photoWithGps())).status).toBe(200);
    const created = await share(owner, a);
    expect((await open(created.token, "/images/cover")).status).toBe(404);
  });

  it("stops serving after revoke, expiry and recipe deletion", async () => {
    const { owner } = await setup();
    const recipe = await createFullRecipe(owner);
    expect((await uploadPicture(app, owner, `/recipes/${recipe.id}/cover`, await photoWithGps())).status).toBe(200);
    const created = await share(owner, recipe);
    const expiring = await share(owner, recipe, { expiresInDays: 1 });
    expect((await open(created.token, "/images/cover")).status).toBe(200);
    test.ctx.db.update(shareLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, expiring.link.id)).run();
    expect((await open(expiring.token, "/images/cover")).status).toBe(404);
    await call(app, owner, `/recipes/${recipe.id}/share-links/${created.link.id}`, { method: "DELETE" });
    expect((await open(created.token, "/images/cover")).status).toBe(404);
    const another = await share(owner, recipe);
    expect((await open(another.token, "/images/cover")).status).toBe(200);
    expect((await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await open(another.token, "/images/cover")).status).toBe(404);
  });
});

describe("rate limit", () => {
  it("limits the recipe and the images per client", async () => {
    test.cleanup();
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { owner } = await setup();
    const created = await share(owner, await createFullRecipe(owner));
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
    const created = await share(owner, await createFullRecipe(owner));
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

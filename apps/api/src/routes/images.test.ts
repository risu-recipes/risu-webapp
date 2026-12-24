import type { TestUser } from "../test/authHelpers";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { recipeCoverUrl, stepPictureUrl } from "@risu/shared/image";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { images, recipes } from "../db/schema";
import { updateSettings } from "../lib/instance/settings";
import { setCover, setStepPicture } from "../lib/recipes/recipePictures";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold, leaveHousehold } from "../test/householdHelpers";
import { metadataOf, photoWithGps, uploadPicture } from "../test/images";
import { listen } from "../test/liveHelpers";
import { restoreClock, tick } from "../test/timing";

afterEach(restoreClock);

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
  const admin = await createTestUser(test.ctx);
  const owner = await createTestUser(test.ctx);
  const member = await createTestUser(test.ctx);
  const other = await createTestUser(test.ctx);
  const banned = await createTestUser(test.ctx, { banned: true });
  createHousehold(test.ctx, [owner, member]);
  return { admin, owner, member, other, banned };
}

/** A recipe with the steps `s1` and `s2`, which can take a picture; returns its id */
async function createRecipeWithSteps(user: TestUser, visibility: string): Promise<string> {
  return (await createRecipe(app, user, { visibility, stepCategories: [{ steps: [{ id: "s1", text: "Boil" }, { id: "s2", text: "Stir" }] }] })).id;
}

const cover = (id: string) => `/recipes/${id}/cover`;
const avatarPath = "/me/avatar";
const picture = (id: string, stepId: string) => `/recipes/${id}/steps/${stepId}/picture`;
const read = (path: string, user?: TestUser, headers: Record<string, string> = {}) => app.request(path, { headers: { ...(user ? { cookie: user.cookie } : {}), ...headers } });

describe("cover upload", () => {
  it("stores a cover and a thumbnail, WebP without metadata, and answers with the recipe", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const response = await uploadPicture(app, owner, cover(id), await photoWithGps(2000, 1000));
    expect(response.status).toBe(200);
    const recipe = await jsonOf(response);
    expect(recipe).toMatchObject({ id, hasCover: true, stepPictureIds: [] });
    expect(recipe.imageVersion).toBeGreaterThan(0);

    const large = new Uint8Array(await (await read(recipeCoverUrl(recipe, "cover")!, owner)).arrayBuffer());
    const small = new Uint8Array(await (await read(recipeCoverUrl(recipe, "thumb")!, owner)).arrayBuffer());
    for (const file of [large, small]) {
      const metadata = await metadataOf(file);
      expect(metadata.format).toBe("webp");
      expect(metadata.exif).toBeUndefined();
    }
    expect((await metadataOf(large)).width).toBe(800);
    expect((await metadataOf(small)).width).toBe(320);
  });

  it("replaces the cover and changes the version", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const first = await jsonOf(await uploadPicture(app, owner, cover(id), await photoWithGps()));
    tick();
    const second = await jsonOf(await uploadPicture(app, owner, cover(id), await photoWithGps()));
    expect(second.imageVersion).toBeGreaterThan(first.imageVersion);
    expect(test.ctx.db.select().from(images).all().filter((row) => row.kind === "cover")).toHaveLength(1);
  });

  it("is removed with DELETE, thumbnail included", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    const response = await call(app, owner, cover(id), { method: "DELETE" });
    expect(await jsonOf(response)).toMatchObject({ hasCover: false, imageVersion: 0 });
    expect(test.ctx.db.select().from(images).all()).toHaveLength(0);
    expect((await read(`/api/v1/images/recipes/${id}/cover`, owner)).status).toBe(404);
    expect((await read(`/api/v1/images/recipes/${id}/cover-thumb`, owner)).status).toBe(404);
  });

  it("rejects a file that is not an image, and a file that is too large", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const text = await uploadPicture(app, owner, cover(id), new TextEncoder().encode("hello"));
    expect(text.status).toBe(415);
    // sharp in the image cannot decode HEVC, so HEIC photos are not promised
    expect(await jsonOf(text)).toMatchObject({ error: "unsupported_image", message: "The file is not a supported image (JPEG, PNG, WebP, GIF, AVIF or TIFF)" });
    const huge = await uploadPicture(app, owner, cover(id), new Uint8Array(11 * 1024 * 1024));
    expect(huge.status).toBe(413);
    expect(await jsonOf(huge)).toMatchObject({ error: "image_too_large" });
    const empty = await uploadPicture(app, owner, cover(id), new Uint8Array());
    expect(empty.status).toBe(400);
    expect(await jsonOf(empty)).toMatchObject({ error: "validation_failed" });
    expect((await jsonOf(await read(`/api/v1/recipes/${id}`, owner))).hasCover).toBe(false);
  });

  it("takes the size limit from storage.max_upload_mb", async () => {
    async function uploadCover(maxUploadMb: string, bytes: Uint8Array) {
      const limited = createTestContext({ RISU_STORAGE_MAX_UPLOAD_MB: maxUploadMb });
      try {
        const limitedApp = createApp(limited.ctx);
        const owner = await createTestUser(limited.ctx);
        const recipe = await createRecipe(limitedApp, owner);
        return await limitedApp.request(`/api/v1${cover(recipe.id)}`, {
          method: "PUT",
          headers: { "origin": testOrigin, "cookie": owner.cookie, "content-type": "image/jpeg" },
          body: bytes,
        });
      } finally {
        limited.cleanup();
      }
    }
    const lowered = await uploadCover("1", new Uint8Array(2 * 1024 * 1024));
    expect(lowered.status).toBe(413);
    expect(await jsonOf(lowered)).toMatchObject({ error: "image_too_large", message: "The file is larger than 1 MB" });
    // Over the default 10 MB but under a raised limit, so it reaches the decoder, which refuses zeros as not an image
    expect((await uploadCover("20", new Uint8Array(11 * 1024 * 1024))).status).toBe(415);
  });

  it("is refused by the declared size before the body is read, for covers and avatars", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    for (const path of [cover(id), avatarPath]) {
      const response = await app.request(`/api/v1${path}`, {
        method: "PUT",
        headers: { "origin": testOrigin, "cookie": owner.cookie, "content-type": "image/jpeg", "content-length": String(50 * 1024 * 1024) },
        body: new Uint8Array(10),
      });
      expect(response.status).toBe(413);
      expect(await jsonOf(response)).toMatchObject({ error: "image_too_large" });
    }
  });

  it("needs a body", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    for (const path of [cover(id), avatarPath]) {
      const response = await app.request(`/api/v1${path}`, { method: "PUT", headers: { "origin": testOrigin, "cookie": owner.cookie, "content-type": "image/jpeg" } });
      expect(response.status).toBe(400);
      expect(await jsonOf(response)).toMatchObject({ error: "validation_failed" });
    }
  });
});

describe("which part of a cover shows", () => {
  const setPosition = (user: TestUser | undefined, id: string, body: unknown) => call(app, user, `${cover(id)}/position`, { method: "PUT", body });

  it("is the centre at first, is kept with the cover without a new version, and goes with it", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    expect((await setPosition(owner, id, { x: 0, y: 0 })).status).toBe(404);
    const uploaded = await jsonOf(await uploadPicture(app, owner, cover(id), await photoWithGps()));
    expect(uploaded.coverPosition).toEqual({ x: 50, y: 50 });
    tick();
    const response = await setPosition(owner, id, { x: 0, y: 85 });
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toMatchObject({ coverPosition: { x: 0, y: 85 }, imageVersion: uploaded.imageVersion });
    const page = await jsonOf(await call(app, owner, "/recipes"));
    expect(page.items[0].coverPosition).toEqual({ x: 0, y: 85 });
    expect(await jsonOf(await uploadPicture(app, owner, cover(id), await photoWithGps()))).toMatchObject({ coverPosition: { x: 50, y: 50 } });
  });

  it("takes whole percent only", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    for (const body of [{ x: 50 }, { x: -1, y: 50 }, { x: 50, y: 101 }, { x: 1.5, y: 50 }, { x: "50", y: 50 }]) {
      expect((await setPosition(owner, id, body)).status).toBe(400);
    }
  });

  it("is only for the owner to change, and tells open devices", async () => {
    const users = await setup();
    const id = await createRecipeWithSteps(users.owner, "public");
    await uploadPicture(app, users.owner, cover(id), await photoWithGps());
    const events = listen(test.ctx, [userTopic(users.owner.id)]);
    for (const who of ["member", "other", "admin", "banned"] as const) {
      expect((await setPosition(users[who], id, { x: 0, y: 0 })).status).toBe(403);
    }
    expect((await setPosition(undefined, id, { x: 0, y: 0 })).status).toBe(401);
    expect(events).toHaveLength(0);
    expect((await setPosition(users.owner, id, { x: 0, y: 0 })).status).toBe(200);
    expect(events).toHaveLength(1);
  });

  it("goes along to a copy of the recipe", async () => {
    const { owner, other } = await setup();
    const id = await createRecipeWithSteps(owner, "public");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    await setPosition(owner, id, { x: 20, y: 30 });
    const copy = await jsonOf(await call(app, other, `/recipes/${id}/copy`, { body: {} }));
    expect((await jsonOf(await call(app, other, `/recipes/${copy.id}`))).coverPosition).toEqual({ x: 20, y: 30 });
  });
});

describe("who may change images", () => {
  it.each([
    ["owner", 200],
    ["member", 403],
    ["other", 403],
    ["admin", 403],
    ["banned", 403],
  ] as const)("on a public recipe: %s gets %d", async (who, status) => {
    const users = await setup();
    const id = await createRecipeWithSteps(users.owner, "public");
    await uploadPicture(app, users.owner, picture(id, "s1"), await photoWithGps());
    const photo = await photoWithGps();
    expect((await uploadPicture(app, users[who], cover(id), photo)).status).toBe(status);
    expect((await uploadPicture(app, users[who], picture(id, "s2"), photo)).status).toBe(status);
    const removed = await call(app, users[who], cover(id), { method: "DELETE" });
    expect(removed.status).toBe(status);
    const removedStep = await call(app, users[who], picture(id, "s1"), { method: "DELETE" });
    expect(removedStep.status).toBe(status);
  });

  it.each([
    ["member", 403],
    ["other", 404],
    ["admin", 404],
  ] as const)("on a household recipe: %s gets %d", async (who, status) => {
    const users = await setup();
    const id = await createRecipeWithSteps(users.owner, "household");
    expect((await uploadPicture(app, users[who], cover(id), await photoWithGps())).status).toBe(status);
  });

  it("answers 404 for a private recipe of someone else, 401 for visitors", async () => {
    const users = await setup();
    const id = await createRecipeWithSteps(users.owner, "private");
    expect((await uploadPicture(app, users.other, cover(id), await photoWithGps())).status).toBe(404);
    expect((await uploadPicture(app, undefined, cover(id), await photoWithGps())).status).toBe(401);
    expect((await call(app, undefined, cover(id), { method: "DELETE" })).status).toBe(401);
  });

  it("answers 404 for a recipe that does not exist", async () => {
    const { owner } = await setup();
    expect((await uploadPicture(app, owner, cover("nope"), await photoWithGps())).status).toBe(404);
  });
});

describe("who may load images", () => {
  async function recipeWithImages(owner: TestUser, visibility: string) {
    const id = await createRecipeWithSteps(owner, visibility);
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    await uploadPicture(app, owner, picture(id, "s1"), await photoWithGps());
    return id;
  }
  const paths = (id: string) => [`/api/v1/images/recipes/${id}/cover`, `/api/v1/images/recipes/${id}/cover-thumb`, `/api/v1/images/recipes/${id}/steps/s1`];

  async function statuses(id: string, user?: TestUser) {
    return Promise.all(paths(id).map(async (path) => (await read(path, user)).status));
  }

  it("follows a private recipe: the owner only", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.owner, "private");
    expect(await statuses(id, users.owner)).toEqual([200, 200, 200]);
    for (const who of [users.member, users.other, users.admin, users.banned, undefined]) {
      expect(new Set(await statuses(id, who))).toEqual(new Set([who === users.banned ? 403 : 404]));
    }
  });

  it("follows a household recipe: the owner's household", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.owner, "household");
    expect(await statuses(id, users.member)).toEqual([200, 200, 200]);
    expect(await statuses(id, users.other)).toEqual([404, 404, 404]);
    expect(await statuses(id)).toEqual([404, 404, 404]);
  });

  it("follows a public recipe: every signed-in user, visitors while public content is on", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.owner, "public");
    expect(await statuses(id, users.other)).toEqual([200, 200, 200]);
    expect(await statuses(id)).toEqual([404, 404, 404]);
    updateSettings(test.ctx, { publicContent: true });
    expect(await statuses(id)).toEqual([200, 200, 200]);
    expect(await statuses(id, users.banned)).toEqual([403, 403, 403]);
  });

  it("stops for a public recipe once its owner is banned", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.member, "public");
    updateSettings(test.ctx, { publicContent: true });
    test.ctx.db.$client.run("UPDATE user SET banned = 1 WHERE id = ?", [users.member.id]);
    expect(await statuses(id, users.other)).toEqual([404, 404, 404]);
    expect(await statuses(id)).toEqual([404, 404, 404]);
  });

  it("stops when the recipe is made private, and when a member leaves", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.owner, "household");
    expect((await read(paths(id)[0], users.member)).status).toBe(200);
    leaveHousehold(test.ctx, users.member);
    expect((await read(paths(id)[0], users.member)).status).toBe(404);
  });

  it("is 404 for a step without a picture, an unknown recipe and unsafe ids", async () => {
    const users = await setup();
    const id = await recipeWithImages(users.owner, "private");
    expect((await read(`/api/v1/images/recipes/${id}/steps/s2`, users.owner)).status).toBe(404);
    expect((await read("/api/v1/images/recipes/nope/cover", users.owner)).status).toBe(404);
    expect((await read(`/api/v1/images/recipes/${id}/steps/..%2F..%2Fcover`, users.owner)).status).toBe(404);
  });

  it("serves WebP with nosniff", async () => {
    const { owner } = await setup();
    const id = await recipeWithImages(owner, "private");
    const response = await read(paths(id)[0], owner);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Number(response.headers.get("content-length"))).toBeGreaterThan(0);
  });
});

describe("caching", () => {
  it("lets versioned urls visitors may load be cached publicly for a day, others only privately", async () => {
    const { owner } = await setup();
    const pub = await createRecipeWithSteps(owner, "public");
    const priv = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(pub), await photoWithGps());
    await uploadPicture(app, owner, cover(priv), await photoWithGps());
    const cacheOf = async (id: string) => (await read(`/api/v1/images/recipes/${id}/cover?v=1`, owner)).headers.get("cache-control");
    expect(await cacheOf(pub)).toBe("private, max-age=86400");
    updateSettings(test.ctx, { publicContent: true });
    expect(await cacheOf(pub)).toBe("public, max-age=86400");
    expect(await cacheOf(priv)).toBe("private, max-age=86400");
  });

  it("makes browsers ask again when the url has no version", async () => {
    const { owner } = await setup();
    updateSettings(test.ctx, { publicContent: true });
    const id = await createRecipeWithSteps(owner, "public");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    expect((await read(`/api/v1/images/recipes/${id}/cover`, owner)).headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
  });

  it("answers 304 to a matching ETag, and sends the image again after a change", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    const path = `/api/v1/images/recipes/${id}/cover`;
    const etag = (await read(path, owner)).headers.get("etag")!;
    expect(etag).toBeTruthy();
    const again = await read(path, owner, { "if-none-match": etag });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
    // A proxy that compresses weakens the tag, and a client may send several
    expect((await read(path, owner, { "if-none-match": `"other", W/${etag}` })).status).toBe(304);
    tick();
    await uploadPicture(app, owner, cover(id), await photoWithGps(300, 300));
    expect((await read(path, owner, { "if-none-match": etag })).status).toBe(200);
  });

  it("does not answer 304 to someone who may not read the image", async () => {
    const { owner, other } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    const path = `/api/v1/images/recipes/${id}/cover`;
    const etag = (await read(path, owner)).headers.get("etag")!;
    expect((await read(path, other, { "if-none-match": etag })).status).toBe(404);
  });
});

describe("step pictures", () => {
  it("are stored per step, listed in the recipe and built into urls by the shared helper", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const response = await uploadPicture(app, owner, picture(id, "s2"), await photoWithGps(1600, 1200));
    const recipe = await jsonOf(response);
    expect(recipe).toMatchObject({ hasCover: false, stepPictureIds: ["s2"] });
    const loaded = await read(stepPictureUrl(recipe, "s2")!, owner);
    expect(loaded.status).toBe(200);
    expect((await metadataOf(new Uint8Array(await loaded.arrayBuffer()))).width).toBe(800);
    expect(stepPictureUrl(recipe, "s1")).toBeNull();
  });

  it("need an existing step", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    expect((await uploadPicture(app, owner, picture(id, "nope"), await photoWithGps())).status).toBe(404);
    expect((await call(app, owner, picture(id, "nope"), { method: "DELETE" })).status).toBe(404);
  });

  it("are removed with DELETE", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, picture(id, "s1"), await photoWithGps());
    const response = await call(app, owner, picture(id, "s1"), { method: "DELETE" });
    expect((await jsonOf(response)).stepPictureIds).toEqual([]);
    expect(await test.ctx.storage.get(`recipes/${id}/steps/s1.webp`)).toBeNull();
  });

  it("go when their step is deleted in an update, and stay with reordered steps", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, picture(id, "s1"), await photoWithGps());
    await uploadPicture(app, owner, picture(id, "s2"), await photoWithGps());
    const recipe = await jsonOf(await read(`/api/v1/recipes/${id}`, owner));
    const [s1, s2] = recipe.stepCategories[0].steps;

    const reordered = await jsonOf(await request(app, `/api/v1/recipes/${id}`, { method: "PUT", cookie: owner.cookie, body: { ...recipe, stepCategories: [{ steps: [s2, s1] }] } }));
    expect(reordered.stepPictureIds.sort()).toEqual(["s1", "s2"]);

    const trimmed = await jsonOf(await request(app, `/api/v1/recipes/${id}`, { method: "PUT", cookie: owner.cookie, body: { ...recipe, stepCategories: [{ steps: [s2] }] } }));
    expect(trimmed.stepPictureIds).toEqual(["s2"]);
    expect(await test.ctx.storage.get(`recipes/${id}/steps/s1.webp`)).toBeNull();
    expect(await test.ctx.storage.get(`recipes/${id}/steps/s2.webp`)).not.toBeNull();
    expect((await read(`/api/v1/images/recipes/${id}/steps/s1`, owner)).status).toBe(404);
  });
});

describe("recipes with images", () => {
  it("keep no files when the recipe is deleted while a cover is processed", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const pending = setCover(test.ctx, owner, id, await photoWithGps());
    test.ctx.db.delete(recipes).where(eq(recipes.id, id)).run();
    await expect(pending).rejects.toMatchObject({ status: 404 });
    expect(test.ctx.db.select().from(images).all()).toHaveLength(0);
    expect(await test.ctx.storage.get(`recipes/${id}/cover.webp`)).toBeNull();
  });

  it("keep no step picture when the step is removed while it is processed", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const pending = setStepPicture(test.ctx, owner, id, "s1", await photoWithGps());
    test.ctx.db.update(recipes).set({ stepCategories: [{ name: "", steps: [{ id: "s2", text: "Stir", ingredientRefs: [] }] }] }).where(eq(recipes.id, id)).run();
    await expect(pending).rejects.toMatchObject({ status: 404 });
    expect(test.ctx.db.select().from(images).all()).toHaveLength(0);
  });

  it("keep no files when the recipe or the step is deleted while they are written", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const save = test.ctx.images.save.bind(test.ctx.images);
    let meanwhile = async () => {};
    test.ctx.images.save = async (...args) => {
      await meanwhile();
      return save(...args);
    };
    await setStepPicture(test.ctx, owner, id, "s1", await photoWithGps());
    meanwhile = async () => {
      test.ctx.db.update(recipes).set({ stepCategories: [{ name: "", steps: [{ id: "s1", text: "Stir", ingredientRefs: [] }] }] }).where(eq(recipes.id, id)).run();
    };
    await expect(setStepPicture(test.ctx, owner, id, "s2", await photoWithGps())).rejects.toMatchObject({ status: 404 });
    expect(test.ctx.db.select().from(images).all().map((image) => image.stepId)).toEqual(["s1"]);

    meanwhile = async () => {
      await request(app, `/api/v1/recipes/${id}`, { method: "DELETE", cookie: owner.cookie });
    };
    await expect(setCover(test.ctx, owner, id, await photoWithGps())).rejects.toMatchObject({ status: 404 });
    expect(test.ctx.db.select().from(images).all()).toEqual([]);
    expect(existsSync(join(test.dataDir, "images", "recipes", id))).toBe(false);
  });

  it("can drop a step whose old id is not safe for a file name", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    test.ctx.db.update(recipes).set({ stepCategories: [{ name: "", steps: [{ id: "a.b", text: "Old", ingredientRefs: [] }] }] }).where(eq(recipes.id, id)).run();
    const recipe = await jsonOf(await read(`/api/v1/recipes/${id}`, owner));
    const response = await request(app, `/api/v1/recipes/${id}`, { method: "PUT", cookie: owner.cookie, body: { ...recipe, stepCategories: [{ steps: [{ text: "New" }] }] } });
    expect(response.status).toBe(200);
  });

  it("delete the whole folder with the recipe", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    await uploadPicture(app, owner, picture(id, "s1"), await photoWithGps());
    await request(app, `/api/v1/recipes/${id}`, { method: "DELETE", cookie: owner.cookie });
    for (const key of ["cover", "cover-thumb", "steps/s1"]) {
      expect(await test.ctx.storage.get(`recipes/${id}/${key}.webp`)).toBeNull();
    }
    expect(test.ctx.db.select().from(images).all()).toHaveLength(0);
  });

  it("list their image info with one images query for the page", async () => {
    const { owner } = await setup();
    const ids = [await createRecipeWithSteps(owner, "private"), await createRecipeWithSteps(owner, "private"), await createRecipeWithSteps(owner, "private")];
    await uploadPicture(app, owner, cover(ids[0]), await photoWithGps());
    const prepare = spyOn(test.ctx.db.$client, "prepare");
    const page = await jsonOf(await request(app, "/api/v1/recipes", { cookie: owner.cookie }));
    const imageQueries = prepare.mock.calls.filter(([sql]) => String(sql).includes("from \"images\""));
    expect(imageQueries).toHaveLength(1);
    expect(page.items.find((item: { id: string }) => item.id === ids[0])).toMatchObject({ hasCover: true });
    expect(page.items.find((item: { id: string }) => item.id === ids[1])).toMatchObject({ hasCover: false, imageVersion: 0 });
  });
});

describe("live updates", () => {
  it("tell the owner's and the household's devices after an image change", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "household");
    const events = listen(test.ctx, [userTopic(owner.id), householdTopic("h")]);
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    await uploadPicture(app, owner, picture(id, "s1"), await photoWithGps());
    await call(app, owner, cover(id), { method: "DELETE" });
    await call(app, owner, picture(id, "s1"), { method: "DELETE" });
    expect(events).toHaveLength(8);
    expect(events.every((event) => event.type === "changed" && event.payload.resource === "recipe" && event.payload.id === id)).toBe(true);
  });

  it("stay quiet for a private recipe's household and for failed uploads", async () => {
    const { owner } = await setup();
    const id = await createRecipeWithSteps(owner, "private");
    const events = listen(test.ctx, [householdTopic("h")]);
    await uploadPicture(app, owner, cover(id), await photoWithGps());
    await uploadPicture(app, owner, cover(id), new TextEncoder().encode("nope"));
    expect(events).toHaveLength(0);
  });
});

describe("avatars", () => {
  it("are uploaded, stored as a square WebP and set as the user's image", async () => {
    const { owner } = await setup();
    const response = await uploadPicture(app, owner, avatarPath, await photoWithGps(400, 200));
    expect(response.status).toBe(200);
    const { image } = await jsonOf(response);
    expect(image).toStartWith(`/api/v1/images/avatars/${owner.id}?v=`);
    const me = await jsonOf(await read("/api/v1/me", owner));
    expect(me.user.image).toBe(image);
    const file = await read(image, owner);
    const metadata = await metadataOf(new Uint8Array(await file.arrayBuffer()));
    expect([metadata.format, metadata.width, metadata.height, metadata.exif]).toEqual(["webp", 256, 256, undefined]);
  });

  it("can be loaded by signed-in users, and by visitors while public content is on", async () => {
    const { owner, other, banned } = await setup();
    await uploadPicture(app, owner, avatarPath, await photoWithGps());
    const path = `/api/v1/images/avatars/${owner.id}`;
    expect((await read(path, other)).status).toBe(200);
    expect((await read(path, other)).headers.get("cache-control")).toBe("private, max-age=0, must-revalidate");
    expect((await read(path, banned)).status).toBe(403);
    expect((await read(path)).status).toBe(404);
    updateSettings(test.ctx, { publicContent: true });
    expect((await read(path)).status).toBe(200);
    expect((await read(path)).headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
  });

  it("are removed with DELETE, clearing the image", async () => {
    const { owner } = await setup();
    await uploadPicture(app, owner, avatarPath, await photoWithGps());
    expect((await call(app, owner, avatarPath, { method: "DELETE" })).status).toBe(204);
    expect((await jsonOf(await read("/api/v1/me", owner))).user.image).toBeNull();
    expect(await test.ctx.storage.get(`avatars/${owner.id}.webp`)).toBeNull();
    expect((await read(`/api/v1/images/avatars/${owner.id}`, owner)).status).toBe(404);
  });

  it("leave a picture from a login provider alone when there is no avatar to remove", async () => {
    const { owner } = await setup();
    test.ctx.db.$client.run("UPDATE user SET image = 'https://sso.example/me.png' WHERE id = ?", [owner.id]);
    await call(app, owner, avatarPath, { method: "DELETE" });
    expect((await jsonOf(await read("/api/v1/me", owner))).user.image).toBe("https://sso.example/me.png");
  });

  it("need an account, and reject non-images", async () => {
    const { owner, banned } = await setup();
    expect((await uploadPicture(app, undefined, avatarPath, await photoWithGps())).status).toBe(401);
    expect((await uploadPicture(app, banned, avatarPath, await photoWithGps())).status).toBe(403);
    expect((await uploadPicture(app, owner, avatarPath, new TextEncoder().encode("x"))).status).toBe(415);
  });
});

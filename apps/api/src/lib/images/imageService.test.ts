import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { images } from "../../db/schema/images";
import { createTestContext } from "../../test/createTestContext";
import { restoreClock, tick } from "../../test/timing";

afterEach(restoreClock);

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const bytes = (length: number) => new Uint8Array(length).fill(7);

describe("image service", () => {
  it("stores the file and writes its row", async () => {
    const { images: service, storage, db } = test.ctx;
    const row = await service.save({ kind: "cover", recipeId: "r1" }, bytes(5), "image/webp");
    expect(row).toMatchObject({ ownerType: "recipe", ownerId: "r1", kind: "cover", stepId: null, path: "recipes/r1/cover.webp", sizeBytes: 5 });
    expect(await storage.exists("recipes/r1/cover.webp")).toBe(true);
    expect(db.select().from(images).all()).toHaveLength(1);
  });

  it("records the step id and user owner", async () => {
    const { images: service } = test.ctx;
    const step = await service.save({ kind: "step", recipeId: "r1", stepId: "s1" }, bytes(1), "image/webp");
    const avatar = await service.save({ kind: "avatar", userId: "u1" }, bytes(1), "image/webp");
    expect(step).toMatchObject({ kind: "step", stepId: "s1", path: "recipes/r1/steps/s1.webp" });
    expect(avatar).toMatchObject({ ownerType: "user", ownerId: "u1", path: "avatars/u1.webp" });
  });

  it("replaces an image in place and moves the updated time forward", async () => {
    const { images: service, db } = test.ctx;
    const first = await service.save({ kind: "cover", recipeId: "r1" }, bytes(5), "image/webp");
    tick();
    const second = await service.save({ kind: "cover", recipeId: "r1" }, bytes(9), "image/webp");
    expect(db.select().from(images).all()).toHaveLength(1);
    expect(second.id).toBe(first.id);
    expect(second.sizeBytes).toBe(9);
    expect(second.updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime());
  });

  it("finds a saved image and null for a missing one", async () => {
    const { images: service } = test.ctx;
    await service.save({ kind: "cover", recipeId: "r1" }, bytes(1), "image/webp");
    expect(service.find({ kind: "cover", recipeId: "r1" })?.path).toBe("recipes/r1/cover.webp");
    expect(service.find({ kind: "cover", recipeId: "other" })).toBeNull();
  });

  it("removes one image: file and row", async () => {
    const { images: service, storage, db } = test.ctx;
    await service.save({ kind: "step", recipeId: "r1", stepId: "s1" }, bytes(1), "image/webp");
    await service.save({ kind: "cover", recipeId: "r1" }, bytes(1), "image/webp");
    await service.remove({ kind: "step", recipeId: "r1", stepId: "s1" });
    expect(await storage.exists("recipes/r1/steps/s1.webp")).toBe(false);
    expect(db.select().from(images).all().map((row) => row.kind)).toEqual(["cover"]);
  });

  it("removes a recipe's folder and rows but not other images", async () => {
    const { images: service, storage, db } = test.ctx;
    await service.save({ kind: "cover", recipeId: "r1" }, bytes(1), "image/webp");
    await service.save({ kind: "cover-thumb", recipeId: "r1" }, bytes(1), "image/webp");
    await service.save({ kind: "step", recipeId: "r1", stepId: "s1" }, bytes(1), "image/webp");
    await service.save({ kind: "cover", recipeId: "r2" }, bytes(1), "image/webp");
    await service.save({ kind: "avatar", userId: "r1" }, bytes(1), "image/webp");

    await service.removeRecipeImages("r1");

    expect(await storage.exists("recipes/r1/cover.webp")).toBe(false);
    expect(await storage.exists("recipes/r1/steps/s1.webp")).toBe(false);
    expect(await storage.exists("recipes/r2/cover.webp")).toBe(true);
    expect(await storage.exists("avatars/r1.webp")).toBe(true);
    expect(db.select().from(images).where(eq(images.ownerId, "r1")).all().map((row) => row.ownerType)).toEqual(["user"]);
    expect(db.select().from(images).all()).toHaveLength(2);
  });
});

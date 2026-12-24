import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { restoreClock, tick } from "../../test/timing";
import { imageInfoFor } from "./recipeImages";

afterEach(restoreClock);

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const bytes = new Uint8Array([1]);

describe("imageInfoFor", () => {
  it("answers for many recipes with one query", async () => {
    const { ctx } = test;
    await ctx.images.save({ kind: "cover", recipeId: "a" }, bytes, "image/webp");
    await ctx.images.save({ kind: "cover-thumb", recipeId: "a" }, bytes, "image/webp");
    await ctx.images.save({ kind: "step", recipeId: "a", stepId: "s1" }, bytes, "image/webp");
    await ctx.images.save({ kind: "step", recipeId: "b", stepId: "s9" }, bytes, "image/webp");
    const prepare = spyOn(ctx.db.$client, "prepare");

    const info = imageInfoFor(ctx.db, ["a", "b", "c"]);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(info.get("a")).toMatchObject({ hasCover: true, stepPictureIds: ["s1"] });
    expect(info.get("b")).toMatchObject({ hasCover: false, stepPictureIds: ["s9"] });
    expect(info.get("c")).toEqual({ hasCover: false, coverPosition: { x: 50, y: 50 }, stepPictureIds: [], imageVersion: 0 });
  });

  it("versions with the newest image of the recipe", async () => {
    const { ctx } = test;
    await ctx.images.save({ kind: "cover", recipeId: "a" }, bytes, "image/webp");
    const first = imageInfoFor(ctx.db, ["a"]).get("a")!.imageVersion;
    expect(first).toBeGreaterThan(0);
    tick();
    await ctx.images.save({ kind: "step", recipeId: "a", stepId: "s" }, bytes, "image/webp");
    expect(imageInfoFor(ctx.db, ["a"]).get("a")!.imageVersion).toBeGreaterThan(first);
  });

  it("does not run a query for no recipes", () => {
    const prepare = spyOn(test.ctx.db.$client, "prepare");
    expect(imageInfoFor(test.ctx.db, []).size).toBe(0);
    expect(prepare).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { getDefaultRecipe } from "@/models/recipe";
import { storeRecipe } from "./storeRecipe";

const mocks = vi.hoisted(() => ({
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  saveCover: vi.fn(),
  saveStepPictures: vi.fn(),
}));

vi.mock("@/api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe }));
vi.mock("@/utils/photos/photoEditor", () => ({ saveCover: mocks.saveCover }));
vi.mock("./stepPictures", () => ({ saveStepPictures: mocks.saveStepPictures }));

const payload = { ...getDefaultRecipe(), title: "Soup" };
const asNew = { createId: "try-1" };
const saved = { recipeId: "r1", baseUpdatedAt: "2026-01-01T00:00:00.000Z" };
const changedElsewhere = new ApiRequestError(409, "recipe_changed", "changed");

describe("storeRecipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createRecipe.mockResolvedValue({ recipe: { id: "new" }, isNew: true });
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    mocks.saveCover.mockResolvedValue(undefined);
    mocks.saveStepPictures.mockResolvedValue([]);
  });

  it("creates a new recipe and applies the cover to it", async () => {
    const result = await storeRecipe(asNew, payload, { photoChange: "remove" });
    expect(mocks.createRecipe).toHaveBeenCalledWith(payload, "try-1");
    expect(mocks.saveCover).toHaveBeenCalledWith(expect.anything(), { photoChange: "remove" });
    expect(result).toEqual({ id: "new" });
  });

  it("replaces an existing recipe, from the version the edit started from", async () => {
    const result = await storeRecipe(saved, payload);
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", payload, "2026-01-01T00:00:00.000Z");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    expect(result).toEqual({ id: "r1" });
  });

  it("changes nothing and says so when there is a newer version", async () => {
    mocks.updateRecipe.mockRejectedValue(changedElsewhere);
    expect(await storeRecipe(saved, payload, { photoChange: "remove" })).toEqual({ id: "r1", hasConflict: true });
    expect(mocks.saveCover).not.toHaveBeenCalled();
  });

  describe("when an earlier try got through and only its answer was lost", () => {
    beforeEach(() => {
      mocks.createRecipe.mockResolvedValue({ recipe: { id: "first", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }, isNew: false });
    });

    it("saves the draft over what that try stored, and brings the pictures", async () => {
      const result = await storeRecipe(asNew, payload, { photoChange: "remove" }, { s1: "remove" });
      expect(mocks.updateRecipe).toHaveBeenCalledWith("first", payload, "2026-01-01T00:00:00.000Z");
      expect(mocks.saveCover).toHaveBeenCalledWith(expect.anything(), { photoChange: "remove" });
      expect(mocks.saveStepPictures).toHaveBeenCalledWith("first", { s1: "remove" }, []);
      expect(result).toEqual({ id: "first" });
    });

    it("does not overwrite what was changed elsewhere since, as the base is the recipe as it was created", async () => {
      mocks.createRecipe.mockResolvedValue({ recipe: { id: "first", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-05T00:00:00.000Z" }, isNew: false });
      mocks.updateRecipe.mockRejectedValue(changedElsewhere);
      expect(await storeRecipe(asNew, payload)).toEqual({ id: "first", hasConflict: true });
      expect(mocks.updateRecipe).toHaveBeenCalledWith("first", payload, "2026-01-01T00:00:00.000Z");
    });
  });

  it("keeps the saved recipe and reports a failed cover", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("too large");
    mocks.saveCover.mockRejectedValue(error);
    expect(await storeRecipe(asNew, payload)).toEqual({ id: "new", photoError: error });
  });

  it("fails when the recipe itself can't be saved, without touching the cover", async () => {
    mocks.createRecipe.mockRejectedValue(new Error("invalid"));
    await expect(storeRecipe(asNew, payload)).rejects.toThrow("invalid");
    expect(mocks.saveCover).not.toHaveBeenCalled();
  });

  it("applies the step pictures to the steps of the saved recipe", async () => {
    const withStep = { ...payload, stepCategories: [{ name: "", steps: [{ id: "s1", text: "Stir", ingredientRefs: [] }] }] };
    const changes = { s1: "remove" as const };
    await storeRecipe(saved, withStep, undefined, changes);
    expect(mocks.saveStepPictures).toHaveBeenCalledWith("r1", changes, ["s1"]);
  });

  it("reports a failed step picture as a failed photo", async () => {
    const error = new Error("gone");
    mocks.saveStepPictures.mockResolvedValue([error]);
    expect(await storeRecipe(saved, payload, undefined, { s1: "remove" })).toEqual({ id: "r1", photoError: error });
  });

  it("reports a rate limit over other photo failures, so the message can say when to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveCover.mockRejectedValue(new Error("too large"));
    const limited = new ApiRequestError(429, "rate_limited", "Too many", undefined, 300);
    mocks.saveStepPictures.mockResolvedValue([new Error("other"), limited]);
    expect(await storeRecipe(saved, payload, { photoChange: { set: new Blob(["x"]), previewUrl: "blob:a" } })).toEqual({ id: "r1", photoError: limited });
  });
});

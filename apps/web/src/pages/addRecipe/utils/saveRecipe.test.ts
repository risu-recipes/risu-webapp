import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { getDefaultRecipe } from "../../../models/recipe";
import { saveRecipe } from "./saveRecipe";

const mocks = vi.hoisted(() => ({
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  saveCover: vi.fn(),
  saveStepPictures: vi.fn(),
}));

vi.mock("../../../api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe }));
vi.mock("./photoEditor", () => ({ saveCover: mocks.saveCover }));
vi.mock("./stepPictures", () => ({ saveStepPictures: mocks.saveStepPictures }));

const payload = { ...getDefaultRecipe(), title: "Soup" };

describe("saveRecipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createRecipe.mockResolvedValue({ id: "new" });
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    mocks.saveCover.mockResolvedValue(undefined);
    mocks.saveStepPictures.mockResolvedValue([]);
  });

  it("creates a new recipe and applies the cover to it", async () => {
    const result = await saveRecipe(undefined, payload, "remove");
    expect(mocks.createRecipe).toHaveBeenCalledWith(payload);
    expect(mocks.saveCover).toHaveBeenCalledWith("new", "remove");
    expect(result).toEqual({ id: "new" });
  });

  it("replaces an existing recipe, from the version the edit started from", async () => {
    const result = await saveRecipe("r1", payload, undefined, {}, "2026-01-01T00:00:00.000Z");
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", payload, "2026-01-01T00:00:00.000Z");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    expect(result).toEqual({ id: "r1" });
  });

  it("keeps the saved recipe and reports a failed cover", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("too large");
    mocks.saveCover.mockRejectedValue(error);
    expect(await saveRecipe(undefined, payload)).toEqual({ id: "new", photoError: error });
  });

  it("fails when the recipe itself can't be saved, without touching the cover", async () => {
    mocks.createRecipe.mockRejectedValue(new Error("invalid"));
    await expect(saveRecipe(undefined, payload)).rejects.toThrow("invalid");
    expect(mocks.saveCover).not.toHaveBeenCalled();
  });

  it("applies the step pictures to the steps of the saved recipe", async () => {
    const withStep = { ...payload, stepCategories: [{ name: "", steps: [{ id: "s1", text: "Stir", ingredientRefs: [] }] }] };
    const changes = { s1: "remove" as const };
    await saveRecipe("r1", withStep, undefined, changes);
    expect(mocks.saveStepPictures).toHaveBeenCalledWith("r1", changes, ["s1"]);
  });

  it("reports a failed step picture as a failed photo", async () => {
    const error = new Error("gone");
    mocks.saveStepPictures.mockResolvedValue([error]);
    expect(await saveRecipe("r1", payload, undefined, { s1: "remove" })).toEqual({ id: "r1", photoError: error });
  });

  it("reports a rate limit over other photo failures, so the message can say when to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveCover.mockRejectedValue(new Error("too large"));
    const limited = new ApiRequestError(429, "rate_limited", "Too many", undefined, 300);
    mocks.saveStepPictures.mockResolvedValue([new Error("other"), limited]);
    expect(await saveRecipe("r1", payload, { set: new Blob(["x"]), previewUrl: "blob:a" })).toEqual({ id: "r1", photoError: limited });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveStepPictures, stepPictureSource } from "./stepPictures";

const mocks = vi.hoisted(() => ({ putStepPicture: vi.fn(), deleteStepPicture: vi.fn() }));

vi.mock("../../../api/images", () => ({ putStepPicture: mocks.putStepPicture, deleteStepPicture: mocks.deleteStepPicture }));

const blob = new Blob(["x"]);

describe("stepPictureSource", () => {
  it("prefers the picked picture, shows nothing after a removal and else the stored one", () => {
    expect(stepPictureSource({ set: blob, previewUrl: "blob:new" }, "/stored")).toBe("blob:new");
    expect(stepPictureSource("remove", "/stored")).toBeNull();
    expect(stepPictureSource(undefined, "/stored")).toBe("/stored");
    expect(stepPictureSource(undefined, null)).toBeNull();
  });
});

describe("saveStepPictures", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uploads and deletes as the changes say", async () => {
    const failed = await saveStepPictures("r1", { s1: { set: blob, previewUrl: "blob:a" }, s2: "remove" }, ["s1", "s2"]);
    expect(mocks.putStepPicture).toHaveBeenCalledWith("r1", "s1", blob);
    expect(mocks.deleteStepPicture).toHaveBeenCalledWith("r1", "s2");
    expect(failed).toEqual([]);
  });

  it("skips the steps that are not in the saved recipe", async () => {
    await saveStepPictures("r1", { gone: "remove", s1: { set: blob, previewUrl: "blob:a" } }, ["s1"]);
    expect(mocks.deleteStepPicture).not.toHaveBeenCalled();
    expect(mocks.putStepPicture).toHaveBeenCalledTimes(1);
  });

  it("goes on after a failure and returns its error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("too large");
    mocks.putStepPicture.mockRejectedValueOnce(error);
    const failed = await saveStepPictures("r1", { s1: { set: blob, previewUrl: "blob:a" }, s2: "remove" }, ["s1", "s2"]);
    expect(failed).toEqual([error]);
    expect(mocks.deleteStepPicture).toHaveBeenCalledWith("r1", "s2");
  });
});

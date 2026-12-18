import type { PhotoChange } from "./photoEditor";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasUpload, previewSrc, removalFor, saveCover } from "./photoEditor";

const mocks = vi.hoisted(() => ({ putCover: vi.fn(), deleteCover: vi.fn() }));

vi.mock("../../../api/images", () => ({ putCover: mocks.putCover, deleteCover: mocks.deleteCover }));

const blob = new Blob(["x"], { type: "image/webp" });
const picked: PhotoChange = { set: blob, previewUrl: "blob:preview" };

describe("hasUpload", () => {
  it("counts the stored cover and the pending change", () => {
    expect(hasUpload(false)).toBe(false);
    expect(hasUpload(true)).toBe(true);
    expect(hasUpload(true, "remove")).toBe(false);
    expect(hasUpload(false, picked)).toBe(true);
  });
});

describe("removalFor", () => {
  it("deletes a stored cover and has nothing to delete for a photo only picked in the editor", () => {
    expect(removalFor(true)).toBe("remove");
    expect(removalFor(false)).toBeUndefined();
  });
});

describe("previewSrc", () => {
  it("shows the picked photo, nothing after a removal, and the stored cover without a change", () => {
    expect(previewSrc(picked)).toBe("blob:preview");
    expect(previewSrc("remove")).toBeNull();
    expect(previewSrc()).toBeUndefined();
  });
});

describe("saveCover", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uploads a picked photo", async () => {
    await saveCover("r1", picked);
    expect(mocks.putCover).toHaveBeenCalledWith("r1", blob);
    expect(mocks.deleteCover).not.toHaveBeenCalled();
  });

  it("deletes the cover on removal", async () => {
    await saveCover("r1", "remove");
    expect(mocks.deleteCover).toHaveBeenCalledWith("r1");
    expect(mocks.putCover).not.toHaveBeenCalled();
  });

  it("does nothing without a change", async () => {
    await saveCover("r1");
    expect(mocks.putCover).not.toHaveBeenCalled();
    expect(mocks.deleteCover).not.toHaveBeenCalled();
  });
});

import type { PhotoChange } from "./photoEditor";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasCoverChange, pictureSrc, removalFor, saveCover } from "./photoEditor";

const blob = new Blob(["x"], { type: "image/webp" });
const picked: PhotoChange = { set: blob, previewUrl: "blob:preview" };

describe("hasCoverChange", () => {
  it("counts another picture, no picture and another position", () => {
    expect(hasCoverChange({})).toBe(false);
    expect(hasCoverChange({ photoChange: picked })).toBe(true);
    expect(hasCoverChange({ photoChange: "remove" })).toBe(true);
    expect(hasCoverChange({ positionChange: { x: 0, y: 50 } })).toBe(true);
  });
});

describe("removalFor", () => {
  it("deletes a stored cover and has nothing to delete for a photo only picked in the editor", () => {
    expect(removalFor(true)).toBe("remove");
    expect(removalFor(false)).toBeUndefined();
  });
});

describe("pictureSrc", () => {
  it("is the picked photo, nothing after a removal, and the stored cover without a change", () => {
    expect(pictureSrc("/stored", picked)).toBe("blob:preview");
    expect(pictureSrc("/stored", "remove")).toBeNull();
    expect(pictureSrc("/stored")).toBe("/stored");
    expect(pictureSrc(null)).toBeNull();
  });
});

describe("saveCover", () => {
  const calls: string[] = [];
  const requests = {
    put: vi.fn(async () => void calls.push("put")),
    remove: vi.fn(async () => void calls.push("remove")),
    setPosition: vi.fn(async () => void calls.push("setPosition")),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
  });

  it("uploads a picked photo, then says which part of it shows", async () => {
    await saveCover(requests, { photoChange: picked, positionChange: { x: 10, y: 20 } });
    expect(requests.put).toHaveBeenCalledWith(blob);
    expect(requests.setPosition).toHaveBeenCalledWith({ x: 10, y: 20 });
    expect(calls).toEqual(["put", "setPosition"]);
  });

  it("does not move the old photo when the new one could not be uploaded", async () => {
    requests.put.mockRejectedValueOnce(new Error("too large"));
    await expect(saveCover(requests, { photoChange: picked, positionChange: { x: 10, y: 20 } })).rejects.toThrow("too large");
    expect(requests.setPosition).not.toHaveBeenCalled();
  });

  it("deletes the cover on removal", async () => {
    await saveCover(requests, { photoChange: "remove" });
    expect(calls).toEqual(["remove"]);
  });

  it("does nothing without a change", async () => {
    await saveCover(requests, {});
    expect(calls).toEqual([]);
  });
});

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePhotoEditor } from "./usePhotoEditor";

const mocks = vi.hoisted(() => ({
  compressRecipePhoto: vi.fn(),
  toastDanger: vi.fn(),
}));

vi.mock("../utils/photos/compressImage", () => ({
  compressRecipePhoto: mocks.compressRecipePhoto,
}));
vi.mock("@heroui/react", () => ({ toast: { danger: mocks.toastDanger } }));

const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
const photo = new Blob(["full"], { type: "image/webp" });

const without = { hasCover: false, coverPosition: { x: 50, y: 50 } };
const withCover = { hasCover: true, coverPosition: { x: 50, y: 80 } };

/** A compression that finishes when `finish` is called. */
function deferred() {
  let finish!: (value: Blob) => void;
  const promise = new Promise<Blob>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}

describe("usePhotoEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
  });

  it("applies a picked photo with a preview", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(photo);
    const { result } = renderHook(() => usePhotoEditor(without));
    await act(() => result.current.pick(file));
    expect(result.current.photoChange).toEqual({ set: photo, previewUrl: "blob:preview" });
    expect(result.current.isCompressing).toBe(false);
  });

  it("is compressing until the photo is ready", async () => {
    const compression = deferred();
    mocks.compressRecipePhoto.mockReturnValue(compression.promise);
    const { result } = renderHook(() => usePhotoEditor(without));
    let picking!: Promise<void>;
    act(() => {
      picking = result.current.pick(file);
    });
    expect(result.current.isCompressing).toBe(true);
    await act(async () => {
      compression.finish(photo);
      await picking;
    });
    expect(result.current.isCompressing).toBe(false);
  });

  it("removing a picked photo of a recipe without a cover leaves no change, and frees the preview", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(photo);
    const { result } = renderHook(() => usePhotoEditor(without));
    await act(() => result.current.pick(file));
    act(() => result.current.remove());
    expect(result.current.photoChange).toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("removing the photo of a recipe with a cover deletes the cover on save", () => {
    const { result } = renderHook(() => usePhotoEditor(withCover));
    act(() => result.current.remove());
    expect(result.current.photoChange).toBe("remove");
  });

  it("drops a pick that finishes after the photo was removed", async () => {
    const compression = deferred();
    mocks.compressRecipePhoto.mockReturnValue(compression.promise);
    const { result } = renderHook(() => usePhotoEditor(without));
    let picking!: Promise<void>;
    act(() => {
      picking = result.current.pick(file);
    });
    act(() => result.current.remove());
    expect(result.current.isCompressing).toBe(false);
    await act(async () => {
      compression.finish(photo);
      await picking;
    });
    expect(result.current.photoChange).toBeUndefined();
  });

  it("applies only the latest of two picks", async () => {
    const first = deferred();
    const second = deferred();
    mocks.compressRecipePhoto.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => usePhotoEditor(without));
    const secondPhoto = new Blob(["second"]);
    let picks!: Promise<void>[];
    act(() => {
      picks = [result.current.pick(file), result.current.pick(file)];
    });
    await act(async () => {
      second.finish(secondPhoto);
      first.finish(photo);
      await Promise.all(picks);
    });
    expect(result.current.photoChange).toMatchObject({ set: secondPhoto });
    expect(result.current.isCompressing).toBe(false);
  });

  it("drops a pick that finishes after unmounting", async () => {
    const compression = deferred();
    mocks.compressRecipePhoto.mockReturnValue(compression.promise);
    const { result, unmount } = renderHook(() => usePhotoEditor(without));
    let picking!: Promise<void>;
    act(() => {
      picking = result.current.pick(file);
    });
    unmount();
    compression.finish(photo);
    await picking;
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("changes which part of the stored cover shows, and has nothing to save once it is back where it was", () => {
    const { result } = renderHook(() => usePhotoEditor(withCover));
    expect(result.current).toMatchObject({ position: { x: 50, y: 80 }, positionChange: undefined });
    act(() => result.current.adjust({ x: 50, y: 20 }));
    expect(result.current).toMatchObject({ position: { x: 50, y: 20 }, positionChange: { x: 50, y: 20 }, photoChange: undefined });
    act(() => result.current.adjust({ x: 50, y: 80 }));
    expect(result.current.positionChange).toBeUndefined();
  });

  it("starts a new photo centred, whatever was chosen for the one before", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(photo);
    const { result } = renderHook(() => usePhotoEditor(withCover));
    act(() => result.current.adjust({ x: 0, y: 0 }));
    await act(() => result.current.pick(file));
    expect(result.current).toMatchObject({ position: { x: 50, y: 50 }, positionChange: undefined });
    // The server centres it too, so where the stored one was is a change for this one
    act(() => result.current.adjust({ x: 50, y: 80 }));
    expect(result.current.positionChange).toEqual({ x: 50, y: 80 });
  });

  it("forgets the position with the photo that is removed", () => {
    const { result } = renderHook(() => usePhotoEditor(withCover));
    act(() => result.current.adjust({ x: 0, y: 0 }));
    act(() => result.current.remove());
    expect(result.current).toMatchObject({ photoChange: "remove", positionChange: undefined });
  });

  it("tells the user when the photo can't be processed", async () => {
    mocks.compressRecipePhoto.mockRejectedValue(new Error("This file is not an image."));
    const { result } = renderHook(() => usePhotoEditor(without));
    await act(() => result.current.pick(file));
    expect(mocks.toastDanger).toHaveBeenCalledWith("This file is not an image.");
    expect(result.current.isCompressing).toBe(false);
    expect(result.current.photoChange).toBeUndefined();
  });
});

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStepPictures } from "./useStepPictures";

const mocks = vi.hoisted(() => ({ compressRecipePhoto: vi.fn(), toastDanger: vi.fn() }));

vi.mock("../../../utils/imageUtils/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@heroui/react", () => ({ toast: { danger: mocks.toastDanger } }));

const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
const picture = new Blob(["picture"]);

describe("useStepPictures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let count = 0;
    URL.createObjectURL = vi.fn(() => `blob:preview${++count}`);
    URL.revokeObjectURL = vi.fn();
  });

  it("keeps a picked picture with a preview for its step", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(picture);
    const { result } = renderHook(() => useStepPictures());
    await act(() => result.current.pick("s1", file));
    expect(result.current.changes).toEqual({ s1: { set: picture, previewUrl: "blob:preview1" } });
    expect(result.current.isCompressing).toBe(false);
  });

  it("frees the old preview when a step gets another picture", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(picture);
    const { result } = renderHook(() => useStepPictures());
    await act(() => result.current.pick("s1", file));
    await act(() => result.current.pick("s1", file));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview1");
    expect(result.current.changes.s1).toMatchObject({ previewUrl: "blob:preview2" });
  });

  it("removing a stored picture deletes it on save, removing a picked one leaves no change", async () => {
    mocks.compressRecipePhoto.mockResolvedValue(picture);
    const { result } = renderHook(() => useStepPictures());
    act(() => result.current.remove("stored", true));
    await act(() => result.current.pick("new", file));
    act(() => result.current.remove("new", false));
    expect(result.current.changes).toEqual({ stored: "remove" });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview1");
  });

  it("drops a pick that finishes after the picture was removed", async () => {
    let finish!: (value: Blob) => void;
    mocks.compressRecipePhoto.mockReturnValue(new Promise<Blob>((resolve) => {
      finish = resolve;
    }));
    const { result } = renderHook(() => useStepPictures());
    let picking!: Promise<void>;
    act(() => {
      picking = result.current.pick("s1", file);
    });
    expect(result.current.isCompressing).toBe(true);
    act(() => result.current.remove("s1", false));
    await act(async () => {
      finish(picture);
      await picking;
    });
    expect(result.current.changes).toEqual({});
    expect(result.current.isCompressing).toBe(false);
  });

  it("tells the user when a picture can't be processed", async () => {
    mocks.compressRecipePhoto.mockRejectedValue(new Error("This file is not an image."));
    const { result } = renderHook(() => useStepPictures());
    await act(() => result.current.pick("s1", file));
    expect(mocks.toastDanger).toHaveBeenCalledWith("This file is not an image.");
    expect(result.current.changes).toEqual({});
  });
});

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { useAvatar } from "./useAvatar";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  uploadAvatar: vi.fn(),
  removeAvatar: vi.fn(),
  compressAvatar: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));
vi.mock("../../../api/me", () => ({ uploadAvatar: mocks.uploadAvatar, removeAvatar: mocks.removeAvatar }));
vi.mock("../../../utils/imageUtils/compressImage", () => ({ compressAvatar: mocks.compressAvatar }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useAvatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("compresses and uploads the picked file, then reads the user again", async () => {
    const compressed = new Blob(["x"], { type: "image/webp" });
    mocks.compressAvatar.mockResolvedValue(compressed);
    mocks.uploadAvatar.mockResolvedValue("/api/v1/images/avatars/u1?v=1");
    const file = new File(["x"], "me.png", { type: "image/png" });
    const { result } = renderHook(() => useAvatar());
    await act(() => result.current.pick(file));
    expect(mocks.compressAvatar).toHaveBeenCalledWith(file);
    expect(mocks.uploadAvatar).toHaveBeenCalledWith(compressed);
    expect(mocks.refresh).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith("Photo updated");
  });

  it("removes the photo", async () => {
    mocks.removeAvatar.mockResolvedValue(undefined);
    const { result } = renderHook(() => useAvatar());
    await act(() => result.current.remove());
    expect(mocks.removeAvatar).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith("Photo removed");
  });

  it("names why an upload was refused", async () => {
    mocks.compressAvatar.mockResolvedValue(new Blob(["x"]));
    mocks.uploadAvatar.mockRejectedValue(new ApiRequestError(415, "unsupported_image", "No"));
    const { result } = renderHook(() => useAvatar());
    await act(() => result.current.pick(new File(["x"], "me.gif")));
    expect(mocks.toast.danger).toHaveBeenCalledWith("This file is not a supported image.");
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("says when to try again after uploading too many photos", async () => {
    mocks.compressAvatar.mockResolvedValue(new Blob(["x"]));
    mocks.uploadAvatar.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Too many", undefined, 290));
    const { result } = renderHook(() => useAvatar());
    await act(() => result.current.pick(new File(["x"], "me.png")));
    expect(mocks.toast.danger).toHaveBeenCalledWith("You uploaded a lot of photos. Try again in 5 minutes.");
  });
});

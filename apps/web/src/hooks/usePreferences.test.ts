import type { PublicUser } from "@risu/shared/user";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { usePreferences } from "./usePreferences";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  refresh: vi.fn(),
  updatePreferences: vi.fn(),
  toast: { danger: vi.fn() },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, refresh: mocks.refresh }) }));
vi.mock("../api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("usePreferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.updatePreferences.mockResolvedValue({});
  });

  it("saves the change and reloads the user", async () => {
    const { result } = renderHook(() => usePreferences());
    await act(() => result.current.save({ units: "metric" }));
    expect(mocks.updatePreferences).toHaveBeenCalledWith({ units: "metric" });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("saves nothing for a visitor", async () => {
    mocks.user = null;
    const { result } = renderHook(() => usePreferences());
    await act(() => result.current.save({ theme: "dark" }));
    expect(mocks.updatePreferences).not.toHaveBeenCalled();
  });

  it("tells when saving failed", async () => {
    mocks.updatePreferences.mockRejectedValue(new ApiRequestError(500, "internal", "offline"));
    const { result } = renderHook(() => usePreferences());
    await act(() => result.current.save({ theme: "dark" }));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not save this setting");
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

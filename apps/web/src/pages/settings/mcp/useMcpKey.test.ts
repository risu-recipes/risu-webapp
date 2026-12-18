import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMcpKey } from "./useMcpKey";

const mocks = vi.hoisted(() => ({ createApiKey: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../api/apiKeys", () => ({ createApiKey: mocks.createApiKey }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useMcpKey", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("makes a dated key for every tool but the admin ones, expiring in a year, and keeps the secret until dismissed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 17, 12));
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_secret" });
    const { result } = renderHook(() => useMcpKey());
    await act(() => result.current.createKey());
    expect(mocks.createApiKey).toHaveBeenCalledWith({
      name: "MCP client 2026-12-17",
      scopes: ["recipes:read", "recipes:write", "shopping_list:read", "shopping_list:write", "meal_plan:read", "meal_plan:write", "household:read", "household:write", "profile:read", "profile:write", "notifications:read", "notifications:write"],
      expiresAt: new Date(new Date(2026, 11, 17, 12).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    });
    vi.useRealTimers();
    expect(result.current.secret).toBe("risu_secret");
    act(() => result.current.dismiss());
    expect(result.current.secret).toBeNull();
  });

  it("has no secret when the key could not be made", async () => {
    mocks.createApiKey.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useMcpKey());
    await act(() => result.current.createKey());
    expect(result.current.secret).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });
});

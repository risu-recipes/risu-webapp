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

  it("makes a dated key with the chosen permissions and end, and keeps the secret until dismissed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 17, 12));
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_secret" });
    const { result } = renderHook(() => useMcpKey());
    await act(() => result.current.createKey(["recipes:read", "shopping_list:write"], 30));
    expect(mocks.createApiKey).toHaveBeenCalledWith({
      name: "MCP client 2026-12-17",
      scopes: ["recipes:read", "shopping_list:write"],
      expiresAt: new Date(new Date(2026, 11, 17, 12).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    vi.useRealTimers();
    expect(result.current.secret).toBe("risu_secret");
    act(() => result.current.dismiss());
    expect(result.current.secret).toBeNull();
  });

  it("has no secret when the key could not be made", async () => {
    mocks.createApiKey.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useMcpKey());
    await act(() => result.current.createKey(["recipes:read"], 0));
    expect(result.current.secret).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("makes a key that never ends when asked", async () => {
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_secret" });
    const { result } = renderHook(() => useMcpKey());
    await act(() => result.current.createKey(["recipes:read"], 0));
    expect(mocks.createApiKey).toHaveBeenCalledWith(expect.objectContaining({ expiresAt: null }));
  });
});

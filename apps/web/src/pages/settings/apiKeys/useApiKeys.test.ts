import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useApiKeys } from "./useApiKeys";

const mocks = vi.hoisted(() => ({
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/apiKeys", () => ({ listApiKeys: mocks.listApiKeys, createApiKey: mocks.createApiKey, revokeApiKey: mocks.revokeApiKey }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useApiKeys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listApiKeys.mockResolvedValue([]);
  });

  it("creates a key, keeps its secret to show once, and lists again", async () => {
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_secret" });
    const { result } = renderHook(() => useApiKeys());
    await waitFor(() => expect(result.current.keys).toBeDefined());
    let done = false;
    await act(async () => {
      done = await result.current.create(" Home ", ["recipes:read"], 0);
    });
    expect(done).toBe(true);
    expect(mocks.createApiKey).toHaveBeenCalledWith({ name: "Home", scopes: ["recipes:read"], expiresAt: null });
    expect(result.current.created?.secret).toBe("risu_secret");
    await waitFor(() => expect(mocks.listApiKeys).toHaveBeenCalledTimes(2));
    act(() => result.current.dismissCreated());
    expect(result.current.created).toBeNull();
  });

  it("shows no secret when creating failed", async () => {
    mocks.createApiKey.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useApiKeys());
    await waitFor(() => expect(result.current.keys).toBeDefined());
    let done = true;
    await act(async () => {
      done = await result.current.create("Home", ["recipes:read"], 0);
    });
    expect(done).toBe(false);
    expect(result.current.created).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("revokes a key and lists again", async () => {
    mocks.revokeApiKey.mockResolvedValue(undefined);
    const { result } = renderHook(() => useApiKeys());
    await waitFor(() => expect(result.current.keys).toBeDefined());
    await act(() => result.current.revoke("k1"));
    expect(mocks.revokeApiKey).toHaveBeenCalledWith("k1");
    await waitFor(() => expect(mocks.listApiKeys).toHaveBeenCalledTimes(2));
  });
});

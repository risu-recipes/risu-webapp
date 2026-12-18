import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { useRecipeShareLinks } from "./useRecipeShareLinks";

const mocks = vi.hoisted(() => ({
  listRecipeShareLinks: vi.fn(),
  createShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../api/shareLinks", () => ({
  listRecipeShareLinks: mocks.listRecipeShareLinks,
  createShareLink: mocks.createShareLink,
  revokeShareLink: mocks.revokeShareLink,
}));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useRecipeShareLinks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listRecipeShareLinks.mockResolvedValue([]);
  });

  it("lists the links of the recipe", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([{ id: "l1" }]);
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toEqual([{ id: "l1" }]));
    expect(mocks.listRecipeShareLinks).toHaveBeenCalledWith("r1");
  });

  it("creates a link with the chosen lifetime, keeps its url and lists again", async () => {
    mocks.createShareLink.mockResolvedValue({ link: { id: "l2" }, token: "t", url: "https://x/s/t" });
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toBeDefined());
    await act(() => result.current.create(7));
    expect(mocks.createShareLink).toHaveBeenCalledWith("r1", { expiresInDays: 7 });
    expect(result.current.created?.url).toBe("https://x/s/t");
    await waitFor(() => expect(mocks.listRecipeShareLinks).toHaveBeenCalledTimes(2));
    act(() => result.current.dismissCreated());
    expect(result.current.created).toBeNull();
  });

  it("creates a link that does not expire without a body field", async () => {
    mocks.createShareLink.mockResolvedValue({ link: { id: "l2" }, token: "t", url: "u" });
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toBeDefined());
    await act(() => result.current.create(0));
    expect(mocks.createShareLink).toHaveBeenCalledWith("r1", {});
  });

  it("says so when the recipe has as many links as it may have", async () => {
    mocks.createShareLink.mockRejectedValue(new ApiRequestError(409, "share_link_limit", "too many"));
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toBeDefined());
    await act(() => result.current.create(0));
    expect(mocks.toast.danger).toHaveBeenCalledWith("This recipe already has 20 working links. Revoke one to create a new one.");
  });

  it("shows no url when creating failed", async () => {
    mocks.createShareLink.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toBeDefined());
    await act(() => result.current.create(0));
    expect(result.current.created).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("revokes a link and lists again", async () => {
    mocks.revokeShareLink.mockResolvedValue(undefined);
    const { result } = renderHook(() => useRecipeShareLinks("r1"));
    await waitFor(() => expect(result.current.links).toBeDefined());
    await act(() => result.current.revoke("l1"));
    expect(mocks.revokeShareLink).toHaveBeenCalledWith("r1", "l1");
    await waitFor(() => expect(mocks.listRecipeShareLinks).toHaveBeenCalledTimes(2));
  });
});

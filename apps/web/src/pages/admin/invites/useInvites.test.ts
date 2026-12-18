import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useInvites } from "./useInvites";

const mocks = vi.hoisted(() => ({
  listInvites: vi.fn(),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/admin", () => ({ listInvites: mocks.listInvites, createInvite: mocks.createInvite, revokeInvite: mocks.revokeInvite }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useInvites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listInvites.mockResolvedValue([]);
  });

  it("lists the open invites first and follows the filter", async () => {
    const { result } = renderHook(() => useInvites());
    await waitFor(() => expect(mocks.listInvites).toHaveBeenCalledWith("open"));
    act(() => result.current.setFilter("all"));
    await waitFor(() => expect(mocks.listInvites).toHaveBeenLastCalledWith(undefined));
    act(() => result.current.setFilter("used"));
    await waitFor(() => expect(mocks.listInvites).toHaveBeenLastCalledWith("used"));
  });

  it("creates an invite, keeps it for its link to be shown, and lists again", async () => {
    mocks.createInvite.mockResolvedValue({ id: "i1", link: "https://x/register?invite=t", emailStatus: "not_sent" });
    const { result } = renderHook(() => useInvites());
    await waitFor(() => expect(result.current.invites).toBeDefined());
    await act(() => result.current.create(" mia@example.com ", 7));
    expect(mocks.createInvite).toHaveBeenCalledWith({ email: "mia@example.com", expiresInDays: 7 });
    expect(result.current.created?.link).toBe("https://x/register?invite=t");
    await waitFor(() => expect(mocks.listInvites).toHaveBeenCalledTimes(2));
    act(() => result.current.dismissCreated());
    expect(result.current.created).toBeNull();
  });

  it("revokes and lists again", async () => {
    mocks.revokeInvite.mockResolvedValue({});
    const { result } = renderHook(() => useInvites());
    await waitFor(() => expect(result.current.invites).toBeDefined());
    await act(() => result.current.revoke("i1"));
    expect(mocks.revokeInvite).toHaveBeenCalledWith("i1");
    await waitFor(() => expect(mocks.listInvites).toHaveBeenCalledTimes(2));
  });

  it("shows no link when creating failed", async () => {
    mocks.createInvite.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useInvites());
    await waitFor(() => expect(result.current.invites).toBeDefined());
    await act(() => result.current.create("", 7));
    expect(result.current.created).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });
});

import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUnreadNotifications } from "./useUnreadNotifications";

const mocks = vi.hoisted(() => ({
  auth: { userLoggedIn: true },
  live: { unreadNotifications: null as number | null, notifications: 0 },
  getUnreadCount: vi.fn(),
}));

vi.mock("../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("../api/notifications", () => ({ getUnreadCount: mocks.getUnreadCount }));

describe("useUnreadNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.auth = { userLoggedIn: true };
    mocks.live = { unreadNotifications: null, notifications: 0 };
    mocks.getUnreadCount.mockResolvedValue(2);
  });

  it("loads the count once", async () => {
    const { result } = renderHook(() => useUnreadNotifications());
    expect(result.current).toBe(0);
    await waitFor(() => expect(result.current).toBe(2));
  });

  it("prefers the count of the live channel", async () => {
    mocks.live = { unreadNotifications: 5, notifications: 0 };
    const { result } = renderHook(() => useUnreadNotifications());
    await waitFor(() => expect(mocks.getUnreadCount).toHaveBeenCalled());
    expect(result.current).toBe(5);
  });

  it("loads the count again after a reconnect, when the live count is gone", async () => {
    mocks.live = { unreadNotifications: 2, notifications: 1 };
    const { result, rerender } = renderHook(() => useUnreadNotifications());
    expect(result.current).toBe(2);
    mocks.getUnreadCount.mockResolvedValue(4);
    mocks.live = { unreadNotifications: null, notifications: 2 };
    rerender();
    await waitFor(() => expect(result.current).toBe(4));
  });

  it("is zero for a visitor and does not ask the server", async () => {
    mocks.auth = { userLoggedIn: false };
    const { result } = renderHook(() => useUnreadNotifications());
    expect(result.current).toBe(0);
    expect(mocks.getUnreadCount).not.toHaveBeenCalled();
  });

  it("stays at zero when the count cannot be loaded", async () => {
    mocks.getUnreadCount.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useUnreadNotifications());
    await waitFor(() => expect(mocks.getUnreadCount).toHaveBeenCalled());
    expect(result.current).toBe(0);
  });
});

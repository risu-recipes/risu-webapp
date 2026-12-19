import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUnreadNotifications } from "./useUnreadNotifications";

const mocks = vi.hoisted(() => ({
  auth: { userLoggedIn: true },
  live: { unreadNotifications: null as number | null },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

describe("useUnreadNotifications", () => {
  beforeEach(() => {
    mocks.auth = { userLoggedIn: true };
    mocks.live = { unreadNotifications: null };
  });

  it("is the count the live provider keeps", () => {
    mocks.live = { unreadNotifications: 5 };
    expect(renderHook(() => useUnreadNotifications()).result.current).toBe(5);
  });

  it("is zero while the count is unknown", () => {
    expect(renderHook(() => useUnreadNotifications()).result.current).toBe(0);
  });

  it("is zero for a visitor", () => {
    mocks.auth = { userLoggedIn: false };
    mocks.live = { unreadNotifications: 3 };
    expect(renderHook(() => useUnreadNotifications()).result.current).toBe(0);
  });
});

import type { Notification } from "@risu/shared/notification";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { useNotifications } from "./useNotifications";

const mocks = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  deleteNotification: vi.fn(),
  acceptInvite: vi.fn(),
  declineInvite: vi.fn(),
  getRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  refresh: vi.fn(),
  live: { notifications: 0 },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../api/notifications", () => ({
  listNotifications: mocks.listNotifications,
  markNotificationRead: mocks.markNotificationRead,
  markAllNotificationsRead: mocks.markAllNotificationsRead,
  deleteNotification: mocks.deleteNotification,
}));
vi.mock("../../api/household", () => ({ acceptInvite: mocks.acceptInvite, declineInvite: mocks.declineInvite }));
vi.mock("../../api/recipes", () => ({ getRecipe: mocks.getRecipe, updateRecipe: mocks.updateRecipe }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));
vi.mock("../../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const request = { id: "n1", kind: "public_request", data: { recipeId: "r1", title: "Plum cake", requesterName: "Mia" }, createdAt: "2026-12-16T10:00:00.000Z", readAt: null } as Notification & { kind: "public_request" };
const invite = { id: "n2", kind: "household_invite", data: { inviteId: "i1", householdName: "Home", inviterName: "Leo" }, createdAt: "2026-12-16T10:00:00.000Z", readAt: null } as Notification & { kind: "household_invite" };

const list = (items: Notification[], total = items.length, page = 1) => ({ items, total, page, pageSize: 25, unread: items.length });
const numbered = (from: number, count: number) => Array.from({ length: count }, (_, index) => ({ ...request, id: `n${from + index}` }));

describe("useNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.live = { notifications: 0 };
    mocks.listNotifications.mockResolvedValue(list([request, invite]));
  });

  it("lists the notifications with the unread count", async () => {
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.unread).toBe(2);
    expect(mocks.listNotifications).toHaveBeenCalledWith({ page: 1, pageSize: 25 });
    expect(result.current.hasMore).toBe(false);
  });

  it("lets the next page be asked for again after it failed", async () => {
    mocks.listNotifications.mockImplementation(({ page }: { page: number }) => Promise.resolve(list(numbered((page - 1) * 25, 25), 60, page)));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toHaveLength(25));
    mocks.listNotifications.mockRejectedValue(new Error("offline"));
    act(() => result.current.showMore());
    expect(result.current.isLoadingMore).toBe(true);
    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));
    expect(result.current.items).toHaveLength(25);
    mocks.listNotifications.mockImplementation(({ page }: { page: number }) => Promise.resolve(list(numbered((page - 1) * 25, 25), 60, page)));
    act(() => result.current.showMore());
    await waitFor(() => expect(result.current.items!.length).toBeGreaterThan(25));
  });

  it("appends the next pages while the server has more, past 100 too", async () => {
    // 130 notifications in pages of 25
    mocks.listNotifications.mockImplementation(({ page }: { page: number }) => Promise.resolve(list(numbered((page - 1) * 25, Math.min(25, 130 - (page - 1) * 25)), 130, page)));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toHaveLength(25));
    for (const shown of [50, 75, 100, 125, 130]) {
      expect(result.current.hasMore).toBe(true);
      act(() => result.current.showMore());
      await waitFor(() => expect(result.current.items).toHaveLength(shown));
    }
    expect(result.current.hasMore).toBe(false);
    expect(result.current.items?.at(-1)?.id).toBe("n129");
    expect(mocks.listNotifications).toHaveBeenLastCalledWith({ page: 6, pageSize: 25 });
  });

  it("keeps the list on screen while the next page loads", async () => {
    mocks.listNotifications.mockResolvedValue(list([request], 40));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    mocks.listNotifications.mockReturnValue(new Promise(() => {}));
    act(() => result.current.showMore());
    expect(mocks.listNotifications).toHaveBeenLastCalledWith({ page: 2, pageSize: 25 });
    expect(result.current.items).toHaveLength(1);
  });

  it("loads again when the live channel reports a change", async () => {
    const { result, rerender } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    mocks.live = { notifications: 1 };
    rerender();
    await waitFor(() => expect(mocks.listNotifications).toHaveBeenCalledTimes(2));
  });

  it("marks one or all as read and loads again", async () => {
    mocks.markNotificationRead.mockResolvedValue(1);
    mocks.markAllNotificationsRead.mockResolvedValue(0);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.markRead("n1"));
    expect(mocks.markNotificationRead).toHaveBeenCalledWith("n1");
    await act(() => result.current.markAllRead());
    expect(mocks.markAllNotificationsRead).toHaveBeenCalled();
    await waitFor(() => expect(mocks.listNotifications).toHaveBeenCalledTimes(3));
  });

  it("makes the recipe public and drops the request", async () => {
    const recipe = { id: "r1", title: "Plum cake", language: "en", visibility: "private", updatedAt: "2026-12-01T10:00:00.000Z" };
    mocks.getRecipe.mockResolvedValue(recipe);
    mocks.updateRecipe.mockResolvedValue({});
    mocks.deleteNotification.mockResolvedValue(0);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.makePublic(request));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ title: "Plum cake", visibility: "public" }), "2026-12-01T10:00:00.000Z");
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n1");
    expect(mocks.toast.success).toHaveBeenCalledWith("Plum cake is public again");
  });

  it("keeps the request when the recipe could not be made public", async () => {
    mocks.getRecipe.mockRejectedValue(new Error("gone"));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.makePublic(request));
    expect(mocks.deleteNotification).not.toHaveBeenCalled();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("counts the join as done and reloads the account when the notification cannot be deleted", async () => {
    mocks.acceptInvite.mockResolvedValue({});
    mocks.deleteNotification.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    let done!: boolean;
    await act(async () => {
      done = await result.current.accept(invite);
    });
    expect(done).toBe(true);
    expect(mocks.refresh).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(expect.stringContaining("Home"));
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });

  it("accepts a household invite, drops the notification and reloads the account", async () => {
    mocks.acceptInvite.mockResolvedValue({});
    mocks.deleteNotification.mockResolvedValue(0);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.accept(invite));
    expect(mocks.acceptInvite).toHaveBeenCalledWith("i1");
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n2");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("says so when accepting fails because the viewer is already in a household", async () => {
    mocks.acceptInvite.mockRejectedValue(new ApiRequestError(409, "already_in_household", "x"));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.accept(invite));
    expect(mocks.toast.danger).toHaveBeenCalledWith("You are already in a household.");
    expect(mocks.deleteNotification).not.toHaveBeenCalled();
  });

  it("drops the notification and says the invite is no longer valid when accepting finds it gone", async () => {
    mocks.acceptInvite.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    mocks.deleteNotification.mockResolvedValue(1);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.accept(invite));
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n2");
    expect(mocks.toast.danger).toHaveBeenCalledWith("This invite is no longer valid.");
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("declines a household invite and drops the notification", async () => {
    mocks.declineInvite.mockResolvedValue(undefined);
    mocks.deleteNotification.mockResolvedValue(0);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.decline(invite));
    expect(mocks.declineInvite).toHaveBeenCalledWith("i1");
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n2");
  });

  it("drops the notification of an invite that is already gone", async () => {
    mocks.declineInvite.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    mocks.deleteNotification.mockResolvedValue(1);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.decline(invite));
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n2");
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });

  it("keeps the invite notification when declining fails otherwise", async () => {
    mocks.declineInvite.mockRejectedValue(new ApiRequestError(0, "network", "x"));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.decline(invite));
    expect(mocks.deleteNotification).not.toHaveBeenCalled();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("removes a notification", async () => {
    mocks.deleteNotification.mockResolvedValue(1);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.items).toBeDefined());
    await act(() => result.current.remove("n1"));
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n1");
  });
});

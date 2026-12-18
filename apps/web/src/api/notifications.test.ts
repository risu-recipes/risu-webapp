import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteNotification,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  patchNotificationPreferences,
} from "./notifications";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("notifications api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({ unread: 4 });
  });

  it("lists with the query", async () => {
    await listNotifications({ pageSize: 50, unread: true });
    expect(mocks.request).toHaveBeenCalledWith("/notifications", { query: { pageSize: 50, unread: true } });
  });

  it("reads the unread count", async () => {
    expect(await getUnreadCount()).toBe(4);
    expect(mocks.request).toHaveBeenCalledWith("/notifications/unread-count");
  });

  it("answers the unread count that is left after each change", async () => {
    expect(await markNotificationRead("n 1")).toBe(4);
    expect(mocks.request).toHaveBeenLastCalledWith("/notifications/n%201/read", { method: "POST" });
    expect(await markAllNotificationsRead()).toBe(4);
    expect(mocks.request).toHaveBeenLastCalledWith("/notifications/read-all", { method: "POST" });
    expect(await deleteNotification("n1")).toBe(4);
    expect(mocks.request).toHaveBeenLastCalledWith("/notifications/n1", { method: "DELETE" });
  });

  it("patches only the given kinds", async () => {
    await patchNotificationPreferences({ household_invite: { email: true } });
    expect(mocks.request).toHaveBeenCalledWith("/notifications/preferences", { method: "PATCH", body: { kinds: { household_invite: { email: true } } } });
  });
});
